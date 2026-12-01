"""Scientific checks of operating limits and AC-side battery energy accounting."""

from dataclasses import FrozenInstanceError, replace
from math import inf, nan
from typing import Any

import pytest

from flexigrid.assets.battery import Battery, InfeasibleBatteryAction


@pytest.fixture
def battery() -> Battery:
    return Battery(
        capacity_kwh=10,
        max_charge_power_kw=4,
        max_discharge_power_kw=3,
        charge_efficiency=0.9,
        discharge_efficiency=0.8,
        initial_energy_kwh=5,
        min_energy_kwh=1,
        max_energy_kwh=9,
    )


def test_charge_with_efficiency(battery: Battery) -> None:
    result = battery.step(current_energy_kwh=5, charge_power_kw=4, dt_hours=0.25)
    assert result.next_energy_kwh == pytest.approx(5.9)
    assert result.net_power_kw == 4
    assert result.grid_energy_kwh == 1
    assert result.conversion_loss_kwh == pytest.approx(0.1)
    assert result.state_of_charge == pytest.approx(0.59)


def test_discharge_with_efficiency(battery: Battery) -> None:
    result = battery.step(current_energy_kwh=5, discharge_power_kw=2, dt_hours=0.25)
    assert result.next_energy_kwh == pytest.approx(4.375)
    assert result.net_power_kw == -2
    assert result.grid_energy_kwh == -0.5
    assert result.conversion_loss_kwh == pytest.approx(0.125)


@pytest.mark.parametrize("energy,charge,discharge", [(9, 0.1, 0), (1, 0, 0.1)])
def test_operating_energy_limits(
    battery: Battery, energy: float, charge: float, discharge: float
) -> None:
    with pytest.raises(InfeasibleBatteryAction, match="next energy"):
        battery.step(
            current_energy_kwh=energy,
            charge_power_kw=charge,
            discharge_power_kw=discharge,
            dt_hours=0.25,
        )


def test_nameplate_capacity_is_enforced(battery: Battery) -> None:
    full_range = replace(battery, min_energy_kwh=0, max_energy_kwh=10)
    with pytest.raises(InfeasibleBatteryAction, match="next energy"):
        full_range.step(current_energy_kwh=10, charge_power_kw=1, dt_hours=0.25)


@pytest.mark.parametrize("charge,discharge", [(4.001, 0), (0, 3.001), (-1, 0), (0, -1)])
def test_invalid_power_limits(battery: Battery, charge: float, discharge: float) -> None:
    with pytest.raises(InfeasibleBatteryAction, match="power"):
        battery.step(
            current_energy_kwh=5,
            charge_power_kw=charge,
            discharge_power_kw=discharge,
            dt_hours=0.25,
        )


@pytest.mark.parametrize("charge,discharge", [(1, 1), (1e-12, 1e-12), (4, 3)])
def test_no_simultaneous_charge_discharge(
    battery: Battery, charge: float, discharge: float
) -> None:
    with pytest.raises(InfeasibleBatteryAction, match="simultaneous"):
        battery.step(
            current_energy_kwh=5,
            charge_power_kw=charge,
            discharge_power_kw=discharge,
            dt_hours=0.25,
        )


@pytest.mark.parametrize("duration", [0, -0.25, nan, inf, -inf, True, "0.25", None])
def test_invalid_duration(battery: Battery, duration: Any) -> None:
    with pytest.raises(ValueError, match="dt_hours"):
        battery.step(current_energy_kwh=5, dt_hours=duration)


@pytest.mark.parametrize(
    "field,value",
    [
        ("capacity_kwh", 0),
        ("capacity_kwh", -10),
        ("max_charge_power_kw", -1),
        ("max_discharge_power_kw", -1),
        ("charge_efficiency", 0),
        ("charge_efficiency", 1.01),
        ("discharge_efficiency", 0),
        ("discharge_efficiency", -0.1),
        ("discharge_efficiency", 1.01),
        ("min_energy_kwh", -1),
        ("min_energy_kwh", 9),
        ("min_energy_kwh", 10),
        ("max_energy_kwh", 11),
        ("initial_energy_kwh", 0.9),
        ("initial_energy_kwh", 9.1),
    ],
)
def test_invalid_physical_parameters(battery: Battery, field: str, value: float) -> None:
    with pytest.raises(ValueError):
        replace(battery, **{field: value})


@pytest.mark.parametrize("field", list(Battery.__dataclass_fields__))
@pytest.mark.parametrize("value", [nan, inf, -inf, True, "1", None, 10**400])
def test_every_parameter_must_be_finite_real(battery: Battery, field: str, value: Any) -> None:
    with pytest.raises(ValueError, match=field):
        replace(battery, **{field: value})


@pytest.mark.parametrize("field", ["current_energy_kwh", "charge_power_kw", "discharge_power_kw"])
@pytest.mark.parametrize("value", [nan, inf, -inf, True, "1", None])
def test_every_action_input_must_be_finite_real(battery: Battery, field: str, value: Any) -> None:
    kwargs = {"current_energy_kwh": 5, "dt_hours": 0.25, field: value}
    with pytest.raises(ValueError, match=field):
        battery.step(**kwargs)


@pytest.mark.parametrize("energy", [-1, 0.99, 9.01, 11])
def test_current_state_must_be_admissible(battery: Battery, energy: float) -> None:
    with pytest.raises(InfeasibleBatteryAction, match="current energy"):
        battery.step(current_energy_kwh=energy, dt_hours=0.25)


@pytest.mark.parametrize("duration", [1 / 60, 0.25, 0.5, 1])
@pytest.mark.parametrize("charge,discharge", [(0, 0), (4, 0), (0, 3)])
def test_energy_balance(battery: Battery, duration: float, charge: float, discharge: float) -> None:
    result = battery.step(
        current_energy_kwh=5,
        charge_power_kw=charge,
        discharge_power_kw=discharge,
        dt_hours=duration,
    )
    expected_delta = 0.9 * charge * duration - discharge * duration / 0.8
    assert result.next_energy_kwh - 5 == pytest.approx(expected_delta)
    assert result.energy_change_kwh == pytest.approx(expected_delta)
    assert result.grid_energy_kwh == pytest.approx(result.net_power_kw * duration)
    assert result.grid_energy_kwh == pytest.approx(
        result.energy_change_kwh + result.conversion_loss_kwh
    )
    assert result.conversion_loss_kwh >= 0


@pytest.mark.parametrize("energy,charge,discharge,expected", [(8, 4, 0, 9), (2, 0, 4, 1)])
def test_exact_bounds_are_accepted(
    battery: Battery, energy: float, charge: float, discharge: float, expected: float
) -> None:
    ideal = replace(battery, charge_efficiency=1, discharge_efficiency=1, max_discharge_power_kw=4)
    result = ideal.step(
        current_energy_kwh=energy,
        charge_power_kw=charge,
        discharge_power_kw=discharge,
        dt_hours=0.25,
    )
    assert result.next_energy_kwh == expected
    assert result.conversion_loss_kwh == 0


@pytest.mark.parametrize("energy", [1, 5, 9])
def test_idle_preserves_energy_at_boundaries(battery: Battery, energy: float) -> None:
    result = battery.step(current_energy_kwh=energy, dt_hours=0.25)
    assert result.next_energy_kwh == energy
    assert result.grid_energy_kwh == result.conversion_loss_kwh == 0


def test_round_trip_and_explicit_state_chaining(battery: Battery) -> None:
    charge = battery.step(
        current_energy_kwh=battery.initial_energy_kwh, charge_power_kw=4, dt_hours=1
    )
    discharge = battery.step(
        current_energy_kwh=charge.next_energy_kwh,
        discharge_power_kw=2.88,
        dt_hours=1,
    )
    assert discharge.next_energy_kwh == pytest.approx(battery.initial_energy_kwh)
    assert -discharge.grid_energy_kwh / charge.grid_energy_kwh == pytest.approx(0.9 * 0.8)
    assert charge.grid_energy_kwh + discharge.grid_energy_kwh == pytest.approx(
        charge.conversion_loss_kwh + discharge.conversion_loss_kwh
    )
    assert battery.initial_energy_kwh == 5
    with pytest.raises(FrozenInstanceError):
        discharge.next_energy_kwh = 0  # type: ignore[misc]


def test_zero_power_ratings_are_supported(battery: Battery) -> None:
    disabled = replace(battery, max_charge_power_kw=0, max_discharge_power_kw=0)
    assert disabled.step(current_energy_kwh=5, dt_hours=0.25).next_energy_kwh == 5
    with pytest.raises(InfeasibleBatteryAction):
        disabled.step(current_energy_kwh=5, charge_power_kw=0.01, dt_hours=0.25)


def test_overflow_is_rejected(battery: Battery) -> None:
    with pytest.raises(InfeasibleBatteryAction, match="overflowed"):
        battery.step(current_energy_kwh=5, charge_power_kw=4, dt_hours=1e308)


def test_barely_infeasible_action_is_not_clipped(battery: Battery) -> None:
    with pytest.raises(InfeasibleBatteryAction):
        battery.step(current_energy_kwh=9, charge_power_kw=1e-10, dt_hours=0.25)
