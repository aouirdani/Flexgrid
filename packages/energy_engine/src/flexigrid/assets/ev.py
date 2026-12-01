"""Unidirectional EV charging with one deterministic connection window.

Energy is in kWh, AC-side charging power in kW and duration in hours.
No V2G, traction withdrawal, standby loss or delivery guarantee is modeled.
"""

from collections.abc import Sequence
from dataclasses import dataclass
from math import isfinite
from numbers import Integral, Real


class InfeasibleEVAction(ValueError):
    """An EV state, charging action or departure requirement is infeasible."""


def _finite_real(name: str, value: float) -> float:
    """Validate a real input without accepting strings, Booleans or infinities."""
    if isinstance(value, bool) or not isinstance(value, Real):
        raise ValueError(f"{name} must be a finite real number")
    try:
        number = float(value)
    except OverflowError as exc:
        raise ValueError(f"{name} must be representable as a finite float") from exc
    if not isfinite(number):
        raise ValueError(f"{name} must be finite")
    return number


def _step_index(name: str, value: int) -> int:
    """Accept only non-negative integral indices, excluding Booleans."""
    if isinstance(value, bool) or not isinstance(value, Integral) or value < 0:
        raise ValueError(f"{name} must be a non-negative integer")
    return int(value)


def _duration(dt_hours: float) -> float:
    """Validate the common, strictly positive duration of each interval."""
    duration = _finite_real("dt_hours", dt_hours)
    if duration <= 0:
        raise ValueError("dt_hours must be strictly positive")
    return duration


@dataclass(frozen=True, slots=True)
class EVStep:
    """Accepted transition over [t, t+1), with SOC evaluated at t+1.

    ``grid_energy_kwh = energy_change_kwh + conversion_loss_kwh``.
    All energy and power quantities use kWh and kW respectively.
    """

    step_index: int
    current_energy_kwh: float
    next_energy_kwh: float
    charge_power_kw: float
    dt_hours: float
    grid_energy_kwh: float
    energy_change_kwh: float
    conversion_loss_kwh: float
    state_of_charge: float

    @property
    def net_power_kw(self) -> float:
        """Consumed AC-side power; this model never exports power."""
        return self.charge_power_kw


@dataclass(frozen=True, slots=True)
class EVTrajectory:
    """Immutable simulation result starting at boundary 0.

    N intervals produce N step records and N+1 energy/SOC states.
    ``energies_kwh[departure_step]`` is the checked departure state.
    """

    dt_hours: float
    departure_step: int
    energies_kwh: tuple[float, ...]
    states_of_charge: tuple[float, ...]
    steps: tuple[EVStep, ...]

    @property
    def departure_energy_kwh(self) -> float:
        """Stored energy at the departure boundary, before any travel."""
        return self.energies_kwh[self.departure_step]


@dataclass(frozen=True, slots=True, kw_only=True)
class ElectricVehicle:
    """Immutable EV parameters with an explicit caller-managed energy state.

    Connected intervals satisfy arrival_step <= t < departure_step. Initial
    energy is E[0]; without traction or standby losses it is unchanged outside
    the connection window. Bounds are inclusive, strict and never clipped.
    Required departure energy is a lower bound and may be below min_energy_kwh.
    """

    capacity_kwh: float
    max_charge_power_kw: float
    charge_efficiency: float
    initial_energy_kwh: float
    min_energy_kwh: float
    max_energy_kwh: float
    required_departure_energy_kwh: float
    arrival_step: int
    departure_step: int

    def __post_init__(self) -> None:
        for name in (
            "capacity_kwh",
            "max_charge_power_kw",
            "charge_efficiency",
            "initial_energy_kwh",
            "min_energy_kwh",
            "max_energy_kwh",
            "required_departure_energy_kwh",
        ):
            object.__setattr__(self, name, _finite_real(name, getattr(self, name)))
        for name in ("arrival_step", "departure_step"):
            object.__setattr__(self, name, _step_index(name, getattr(self, name)))
        if self.capacity_kwh <= 0:
            raise ValueError("capacity_kwh must be strictly positive")
        if self.max_charge_power_kw <= 0:
            raise ValueError("max_charge_power_kw must be strictly positive")
        if not 0 < self.charge_efficiency <= 1:
            raise ValueError("charge_efficiency must lie in (0, 1]")
        if not 0 <= self.min_energy_kwh < self.max_energy_kwh <= self.capacity_kwh:
            raise ValueError("require 0 <= min_energy_kwh < max_energy_kwh <= capacity_kwh")
        if not self.min_energy_kwh <= self.initial_energy_kwh <= self.max_energy_kwh:
            raise ValueError("initial_energy_kwh must lie within operating bounds")
        if not 0 <= self.required_departure_energy_kwh <= self.max_energy_kwh:
            raise ValueError("required_departure_energy_kwh must lie in [0, max_energy_kwh]")
        if self.arrival_step >= self.departure_step:
            raise ValueError("arrival_step must be strictly before departure_step")

    def _energy(self, current_energy_kwh: float) -> float:
        energy = _finite_real("current_energy_kwh", current_energy_kwh)
        if not self.min_energy_kwh <= energy <= self.max_energy_kwh:
            raise InfeasibleEVAction("current energy lies outside operating bounds")
        return energy

    def is_connected(self, step_index: int) -> bool:
        """Whether charging is available throughout interval [t, t+1)."""
        index = _step_index("step_index", step_index)
        return self.arrival_step <= index < self.departure_step

    def state_of_charge(self, current_energy_kwh: float) -> float:
        """Return the admissible stored energy divided by nominal capacity."""
        return self._energy(current_energy_kwh) / self.capacity_kwh

    def validate_charge_power(self, *, charge_power_kw: float, step_index: int) -> float:
        """Return validated AC power in kW; disconnected intervals require zero."""
        charge = _finite_real("charge_power_kw", charge_power_kw)
        connected = self.is_connected(step_index)
        if not 0 <= charge <= self.max_charge_power_kw:
            raise InfeasibleEVAction("charge power lies outside [0, max_charge_power_kw]")
        if charge > 0 and not connected:
            raise InfeasibleEVAction("charging a disconnected vehicle is forbidden")
        return charge

    def remaining_required_energy_kwh(self, current_energy_kwh: float) -> float:
        """Stored-energy deficit in kWh, independent of remaining time/power.

        Zero means the departure target is already reached. This quantity is
        not a guarantee that the remaining connection window can fill the gap.
        """
        return max(self.required_departure_energy_kwh - self._energy(current_energy_kwh), 0.0)

    def minimum_grid_charge_energy_kwh(self, current_energy_kwh: float) -> float:
        """Minimum AC energy in kWh needed to cover the stored-energy deficit."""
        grid_energy = (
            self.remaining_required_energy_kwh(current_energy_kwh) / self.charge_efficiency
        )
        if not isfinite(grid_energy):
            raise InfeasibleEVAction("required grid energy calculation overflowed")
        return grid_energy

    def validate_departure_energy(self, current_energy_kwh: float) -> None:
        """Reject an admissible energy state that falls short of the departure target."""
        if self.remaining_required_energy_kwh(current_energy_kwh) > 0:
            raise InfeasibleEVAction("departure energy requirement is not met")

    def step(
        self,
        *,
        current_energy_kwh: float,
        step_index: int,
        dt_hours: float,
        charge_power_kw: float = 0.0,
    ) -> EVStep:
        """Compute E[t+1] = E[t] + eta_charge * P_charge[t] * dt.

        The departure target is checked on arrival at the departure boundary
        and for states at/after departure. Invalid inputs raise ValueError;
        physical or departure violations raise its subclass InfeasibleEVAction.
        Neither the vehicle nor the caller's state is mutated.
        """
        energy = self._energy(current_energy_kwh)
        index = _step_index("step_index", step_index)
        duration = _duration(dt_hours)
        charge = self.validate_charge_power(charge_power_kw=charge_power_kw, step_index=index)
        if index >= self.departure_step:
            self.validate_departure_energy(energy)
        grid_energy = charge * duration
        change = self.charge_efficiency * grid_energy
        next_energy = energy + change
        loss = grid_energy - change
        if not all(isfinite(value) for value in (next_energy, grid_energy, change, loss)):
            raise InfeasibleEVAction("energy calculation overflowed")
        if not self.min_energy_kwh <= next_energy <= self.max_energy_kwh:
            raise InfeasibleEVAction("next energy would violate operating bounds")
        if index + 1 == self.departure_step:
            self.validate_departure_energy(next_energy)
        return EVStep(
            step_index=index,
            current_energy_kwh=energy,
            next_energy_kwh=next_energy,
            charge_power_kw=charge,
            dt_hours=duration,
            grid_energy_kwh=grid_energy,
            energy_change_kwh=change,
            conversion_loss_kwh=loss,
            state_of_charge=next_energy / self.capacity_kwh,
        )

    def simulate(
        self, *, charge_power_schedule_kw: Sequence[float], dt_hours: float
    ) -> EVTrajectory:
        """Validate a complete schedule starting at 0 and covering departure.

        len(schedule) >= departure_step is required. Later intervals are
        allowed, with zero charging only. States include the initial boundary;
        an infeasible action or unmet departure target rejects the schedule.
        """
        duration = _duration(dt_hours)
        if len(charge_power_schedule_kw) < self.departure_step:
            raise ValueError("charge_power_schedule_kw must cover departure_step")
        energies = [self.initial_energy_kwh]
        socs = [self.state_of_charge(self.initial_energy_kwh)]
        steps: list[EVStep] = []
        for index, charge in enumerate(charge_power_schedule_kw):
            result = self.step(
                current_energy_kwh=energies[-1],
                step_index=index,
                dt_hours=duration,
                charge_power_kw=charge,
            )
            energies.append(result.next_energy_kwh)
            socs.append(result.state_of_charge)
            steps.append(result)
        return EVTrajectory(
            duration, self.departure_step, tuple(energies), tuple(socs), tuple(steps)
        )
