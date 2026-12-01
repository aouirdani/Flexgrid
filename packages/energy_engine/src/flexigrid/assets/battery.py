"""Deterministic battery balance. Power is measured at the AC connection point.

Positive net power denotes consumption. No clipping, dispatch optimization,
standby losses, degradation or real-world delivery assurance is implemented.
"""

from dataclasses import dataclass
from math import isfinite
from numbers import Real


class InfeasibleBatteryAction(ValueError):
    """An action violates a battery's physical operating limits."""


def _finite_real(name: str, value: float) -> float:
    """Reject non-numeric, Boolean and non-finite inputs, without coercing strings."""
    if isinstance(value, bool) or not isinstance(value, Real):
        raise ValueError(f"{name} must be a finite real number")
    try:
        number = float(value)
    except OverflowError as exc:
        raise ValueError(f"{name} must be representable as a finite float") from exc
    if not isfinite(number):
        raise ValueError(f"{name} must be finite")
    return number


@dataclass(frozen=True, slots=True)
class BatteryStep:
    """Accepted transition and grid-side energy accounting for one interval.

    ``grid_energy_kwh = energy_change_kwh + conversion_loss_kwh``.
    This is a simulation result, not a delivery guarantee.
    """

    current_energy_kwh: float
    next_energy_kwh: float
    charge_power_kw: float
    discharge_power_kw: float
    dt_hours: float
    grid_energy_kwh: float
    energy_change_kwh: float
    conversion_loss_kwh: float
    state_of_charge: float

    @property
    def net_power_kw(self) -> float:
        """Mean consumed power at the connection point; negative when exporting."""
        return self.charge_power_kw - self.discharge_power_kw


@dataclass(frozen=True, slots=True, kw_only=True)
class Battery:
    """Immutable battery parameters; the caller explicitly carries energy state.

    All energies are in kWh, powers in kW and efficiencies dimensionless.
    Bounds are inclusive and checked strictly, without tolerance or clipping.
    Zero charge/discharge rating is allowed to represent a disabled direction.
    """

    capacity_kwh: float
    max_charge_power_kw: float
    max_discharge_power_kw: float
    charge_efficiency: float
    discharge_efficiency: float
    initial_energy_kwh: float
    min_energy_kwh: float
    max_energy_kwh: float

    def __post_init__(self) -> None:
        for name in self.__dataclass_fields__:
            object.__setattr__(self, name, _finite_real(name, getattr(self, name)))
        if self.capacity_kwh <= 0:
            raise ValueError("capacity_kwh must be strictly positive")
        if self.max_charge_power_kw < 0 or self.max_discharge_power_kw < 0:
            raise ValueError("power ratings must be non-negative")
        if not 0 < self.charge_efficiency <= 1 or not 0 < self.discharge_efficiency <= 1:
            raise ValueError("efficiencies must lie in (0, 1]")
        if not 0 <= self.min_energy_kwh < self.max_energy_kwh <= self.capacity_kwh:
            raise ValueError("require 0 <= min_energy_kwh < max_energy_kwh <= capacity_kwh")
        if not self.min_energy_kwh <= self.initial_energy_kwh <= self.max_energy_kwh:
            raise ValueError("initial_energy_kwh must lie within operating bounds")

    def step(
        self,
        *,
        current_energy_kwh: float,
        dt_hours: float,
        charge_power_kw: float = 0.0,
        discharge_power_kw: float = 0.0,
    ) -> BatteryStep:
        """Compute E' = E + eta_c * P_c * dt - P_d * dt / eta_d.

        Powers remain constant during the interval. Any positive finite duration
        is supported; the simulation convention is 0.25 hours. Invalid numbers
        raise ValueError; physically infeasible states/actions raise its subclass
        InfeasibleBatteryAction. Neither this model nor the input state is mutated.
        """
        energy = _finite_real("current_energy_kwh", current_energy_kwh)
        duration = _finite_real("dt_hours", dt_hours)
        charge = _finite_real("charge_power_kw", charge_power_kw)
        discharge = _finite_real("discharge_power_kw", discharge_power_kw)
        if duration <= 0:
            raise ValueError("dt_hours must be strictly positive")
        if not self.min_energy_kwh <= energy <= self.max_energy_kwh:
            raise InfeasibleBatteryAction("current energy lies outside operating bounds")
        if not 0 <= charge <= self.max_charge_power_kw:
            raise InfeasibleBatteryAction("charge power lies outside [0, max_charge_power_kw]")
        if not 0 <= discharge <= self.max_discharge_power_kw:
            raise InfeasibleBatteryAction(
                "discharge power lies outside [0, max_discharge_power_kw]"
            )
        if charge > 0 and discharge > 0:
            raise InfeasibleBatteryAction("simultaneous charge and discharge is forbidden")

        charged_kwh = charge * duration
        discharged_kwh = discharge * duration
        stored_kwh = self.charge_efficiency * charged_kwh
        withdrawn_kwh = discharged_kwh / self.discharge_efficiency
        change = stored_kwh - withdrawn_kwh
        next_energy = energy + change
        grid_energy = charged_kwh - discharged_kwh
        loss = (charged_kwh - stored_kwh) + (withdrawn_kwh - discharged_kwh)
        if not all(isfinite(value) for value in (next_energy, grid_energy, change, loss)):
            raise InfeasibleBatteryAction("energy calculation overflowed")
        if not self.min_energy_kwh <= next_energy <= self.max_energy_kwh:
            raise InfeasibleBatteryAction("next energy would violate operating bounds")

        return BatteryStep(
            current_energy_kwh=energy,
            next_energy_kwh=next_energy,
            charge_power_kw=charge,
            discharge_power_kw=discharge,
            dt_hours=duration,
            grid_energy_kwh=grid_energy,
            energy_change_kwh=change,
            conversion_loss_kwh=loss,
            state_of_charge=next_energy / self.capacity_kwh,
        )
