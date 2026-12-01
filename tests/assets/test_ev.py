"""Physical, temporal and energy-accounting checks for unidirectional EV charging."""

from dataclasses import FrozenInstanceError, replace
from math import inf, nan
from typing import Any

import pytest

from flexigrid.assets import ElectricVehicle, EVStep, EVTrajectory, InfeasibleEVAction


@pytest.fixture
def vehicle() -> ElectricVehicle:
    return ElectricVehicle(
        capacity_kwh=40,
        max_charge_power_kw=8,
        charge_efficiency=0.8,
        initial_energy_kwh=10,
        min_energy_kwh=4,
        max_energy_kwh=36,
        required_departure_energy_kwh=14,
        arrival_step=2,
        departure_step=6,
    )


@pytest.mark.parametrize("efficiency,expected", [(1, 11.25), (0.8, 11), (0.5, 10.625)])
def test_charge_with_efficiency(
    vehicle: ElectricVehicle, efficiency: float, expected: float
) -> None:
    model = replace(vehicle, charge_efficiency=efficiency)
    result = model.step(current_energy_kwh=10, step_index=2, charge_power_kw=5, dt_hours=0.25)
    assert isinstance(result, EVStep)
    assert result.current_energy_kwh == 10
    assert result.next_energy_kwh == pytest.approx(expected)
    assert result.grid_energy_kwh == 1.25
    assert result.net_power_kw == result.charge_power_kw == 5
    assert result.step_index == 2
    assert result.dt_hours == 0.25
    assert result.state_of_charge == pytest.approx(expected / 40)


@pytest.mark.parametrize("energy,expected", [(4, 0.1), (10, 0.25), (36, 0.9)])
def test_soc_uses_nominal_capacity(
    vehicle: ElectricVehicle, energy: float, expected: float
) -> None:
    assert vehicle.state_of_charge(energy) == pytest.approx(expected)


@pytest.mark.parametrize(
    "index,connected",
    [(0, False), (1, False), (2, True), (3, True), (5, True), (6, False), (7, False)],
)
def test_connection_window_is_half_open(
    vehicle: ElectricVehicle, index: int, connected: bool
) -> None:
    assert vehicle.is_connected(index) is connected


@pytest.mark.parametrize("index", [0, 1, 6, 9])
def test_charging_is_forbidden_outside_connection(vehicle: ElectricVehicle, index: int) -> None:
    with pytest.raises(InfeasibleEVAction, match="disconnected"):
        vehicle.step(current_energy_kwh=14, step_index=index, charge_power_kw=1, dt_hours=0.25)


@pytest.mark.parametrize("index", [0, 1, 6, 9])
def test_zero_power_is_allowed_outside_connection(vehicle: ElectricVehicle, index: int) -> None:
    result = vehicle.step(current_energy_kwh=14, step_index=index, dt_hours=0.25)
    assert result.next_energy_kwh == 14
    assert result.grid_energy_kwh == result.conversion_loss_kwh == 0


@pytest.mark.parametrize("power", [-1, -1e-12, 8.001])
def test_negative_or_excessive_power_is_rejected(vehicle: ElectricVehicle, power: float) -> None:
    with pytest.raises(InfeasibleEVAction, match="charge power"):
        vehicle.validate_charge_power(charge_power_kw=power, step_index=2)


@pytest.mark.parametrize("power", [0, 5, 8])
def test_power_validation_accepts_inclusive_limits(vehicle: ElectricVehicle, power: float) -> None:
    assert vehicle.validate_charge_power(charge_power_kw=power, step_index=2) == power


@pytest.mark.parametrize("energy", [-1, 3.999, 36.001, 41])
def test_current_energy_must_be_within_limits(vehicle: ElectricVehicle, energy: float) -> None:
    with pytest.raises(InfeasibleEVAction, match="current energy"):
        vehicle.step(current_energy_kwh=energy, step_index=2, dt_hours=0.25)


def test_idle_at_minimum_energy(vehicle: ElectricVehicle) -> None:
    result = vehicle.step(current_energy_kwh=4, step_index=2, dt_hours=0.25)
    assert result.next_energy_kwh == 4
    assert result.state_of_charge == 0.1


@pytest.mark.parametrize("energy,power", [(36, 1), (35.9, 8), (36, 1e-10)])
def test_energy_excess_is_rejected_without_clipping(
    vehicle: ElectricVehicle, energy: float, power: float
) -> None:
    with pytest.raises(InfeasibleEVAction, match="next energy"):
        vehicle.step(current_energy_kwh=energy, step_index=2, charge_power_kw=power, dt_hours=0.25)


def test_nameplate_capacity_cannot_be_exceeded(vehicle: ElectricVehicle) -> None:
    model = replace(vehicle, max_energy_kwh=40)
    with pytest.raises(InfeasibleEVAction, match="next energy"):
        model.step(current_energy_kwh=40, step_index=2, charge_power_kw=1, dt_hours=0.25)


def test_exact_maximum_energy_is_accepted(vehicle: ElectricVehicle) -> None:
    result = vehicle.step(current_energy_kwh=35, step_index=2, charge_power_kw=5, dt_hours=0.25)
    assert result.next_energy_kwh == 36


def test_final_connected_interval_can_meet_departure_requirement(vehicle: ElectricVehicle) -> None:
    result = vehicle.step(current_energy_kwh=13, step_index=5, charge_power_kw=5, dt_hours=0.25)
    assert result.next_energy_kwh == vehicle.required_departure_energy_kwh
    vehicle.validate_departure_energy(result.next_energy_kwh)


@pytest.mark.parametrize("index", [5, 6, 7])
def test_departure_shortfall_is_rejected_at_the_boundary(
    vehicle: ElectricVehicle, index: int
) -> None:
    with pytest.raises(InfeasibleEVAction, match="departure energy"):
        vehicle.step(current_energy_kwh=13, step_index=index, dt_hours=0.25)


@pytest.mark.parametrize("energy", [14, 20, 36])
def test_departure_energy_may_exceed_requirement(vehicle: ElectricVehicle, energy: float) -> None:
    vehicle.validate_departure_energy(energy)


def test_explicit_departure_validation_rejects_shortfall(vehicle: ElectricVehicle) -> None:
    with pytest.raises(InfeasibleEVAction, match="departure energy"):
        vehicle.validate_departure_energy(13.999)


@pytest.mark.parametrize("energy,stored,grid", [(4, 10, 12.5), (10, 4, 5), (14, 0, 0), (20, 0, 0)])
def test_remaining_stored_and_grid_energy_are_distinct(
    vehicle: ElectricVehicle, energy: float, stored: float, grid: float
) -> None:
    assert vehicle.remaining_required_energy_kwh(energy) == stored
    assert vehicle.minimum_grid_charge_energy_kwh(energy) == grid


def test_valid_plan_returns_boundary_states_and_step_records(vehicle: ElectricVehicle) -> None:
    result = vehicle.simulate(charge_power_schedule_kw=(0, 0, 5, 5, 5, 5), dt_hours=0.25)
    assert isinstance(result, EVTrajectory)
    assert result.energies_kwh == (10, 10, 10, 11, 12, 13, 14)
    assert result.states_of_charge == pytest.approx((0.25, 0.25, 0.25, 0.275, 0.3, 0.325, 0.35))
    assert len(result.steps) == 6
    assert result.steps[2].current_energy_kwh == 10
    assert result.steps[2].next_energy_kwh == 11
    assert result.departure_step == 6
    assert result.departure_energy_kwh == 14
    assert result.dt_hours == 0.25


def test_plan_can_extend_after_departure_with_zero_power(vehicle: ElectricVehicle) -> None:
    result = vehicle.simulate(charge_power_schedule_kw=[0, 0, 5, 5, 5, 5, 0, 0], dt_hours=0.25)
    assert result.energies_kwh == (10, 10, 10, 11, 12, 13, 14, 14, 14)
    assert result.departure_energy_kwh == 14


@pytest.mark.parametrize("plan", [[], [0], [0, 0, 5, 5, 5]])
def test_plan_must_cover_departure_even_when_target_already_met(
    vehicle: ElectricVehicle, plan: list[float]
) -> None:
    model = replace(vehicle, required_departure_energy_kwh=10)
    with pytest.raises(ValueError, match="cover departure_step"):
        model.simulate(charge_power_schedule_kw=plan, dt_hours=0.25)


@pytest.mark.parametrize("plan", [[0, 0, 0, 0, 0, 0], [0, 0, 4, 4, 4, 4]])
def test_plan_with_insufficient_energy_is_rejected(
    vehicle: ElectricVehicle, plan: list[float]
) -> None:
    with pytest.raises(InfeasibleEVAction, match="departure energy"):
        vehicle.simulate(charge_power_schedule_kw=plan, dt_hours=0.25)


@pytest.mark.parametrize("plan", [[1, 0, 5, 5, 5, 5], [0, 0, 5, 5, 5, 5, 1]])
def test_full_plan_checks_disconnected_intervals(
    vehicle: ElectricVehicle, plan: list[float]
) -> None:
    with pytest.raises(InfeasibleEVAction, match="disconnected"):
        vehicle.simulate(charge_power_schedule_kw=plan, dt_hours=0.25)


def test_plan_does_not_hide_an_excessive_power(vehicle: ElectricVehicle) -> None:
    with pytest.raises(InfeasibleEVAction, match="charge power"):
        vehicle.simulate(charge_power_schedule_kw=[0, 0, 9, 5, 5, 5], dt_hours=0.25)


def test_infeasible_target_for_available_time_is_not_silently_relaxed(
    vehicle: ElectricVehicle,
) -> None:
    model = replace(vehicle, required_departure_energy_kwh=36)
    with pytest.raises(InfeasibleEVAction, match="departure energy"):
        model.simulate(charge_power_schedule_kw=[0, 0, 8, 8, 8, 8], dt_hours=0.25)


def test_arrival_zero_and_one_interval_connection(vehicle: ElectricVehicle) -> None:
    model = replace(vehicle, arrival_step=0, departure_step=1, required_departure_energy_kwh=11)
    result = model.simulate(charge_power_schedule_kw=[5], dt_hours=0.25)
    assert result.energies_kwh == (10, 11)
    assert result.departure_energy_kwh == 11


@pytest.mark.parametrize("duration", [1 / 60, 0.25, 0.5, 1])
@pytest.mark.parametrize("power", [0, 5, 8])
def test_interval_energy_balance(vehicle: ElectricVehicle, duration: float, power: float) -> None:
    result = vehicle.step(
        current_energy_kwh=10, step_index=2, charge_power_kw=power, dt_hours=duration
    )
    assert result.grid_energy_kwh == pytest.approx(power * duration)
    assert result.energy_change_kwh == pytest.approx(result.next_energy_kwh - 10)
    assert result.energy_change_kwh == pytest.approx(0.8 * result.grid_energy_kwh)
    assert result.grid_energy_kwh == pytest.approx(
        result.energy_change_kwh + result.conversion_loss_kwh
    )
    assert result.conversion_loss_kwh >= 0


def test_whole_trajectory_energy_balance(vehicle: ElectricVehicle) -> None:
    result = vehicle.simulate(charge_power_schedule_kw=[0, 0, 5, 5, 5, 5], dt_hours=0.25)
    assert sum(step.grid_energy_kwh for step in result.steps) == 5
    assert sum(step.energy_change_kwh for step in result.steps) == 4
    assert sum(step.conversion_loss_kwh for step in result.steps) == 1
    assert result.energies_kwh[-1] - result.energies_kwh[0] == 4


def test_non_default_simulation_duration(vehicle: ElectricVehicle) -> None:
    result = vehicle.simulate(charge_power_schedule_kw=[0, 0, 2.5, 2.5, 2.5, 2.5], dt_hours=0.5)
    assert result.energies_kwh == (10, 10, 10, 11, 12, 13, 14)
    assert result.dt_hours == 0.5


@pytest.mark.parametrize("duration", [0, -0.25, nan, inf, -inf, True, "0.25", None, 10**400])
def test_invalid_step_duration(vehicle: ElectricVehicle, duration: Any) -> None:
    with pytest.raises(ValueError, match="dt_hours"):
        vehicle.step(current_energy_kwh=10, step_index=2, dt_hours=duration)


@pytest.mark.parametrize("duration", [0, -0.25, nan, inf, -inf, True, "0.25", None])
def test_invalid_simulation_duration(vehicle: ElectricVehicle, duration: Any) -> None:
    with pytest.raises(ValueError, match="dt_hours"):
        vehicle.simulate(charge_power_schedule_kw=[0, 0, 5, 5, 5, 5], dt_hours=duration)


@pytest.mark.parametrize(
    "field,value",
    [
        ("capacity_kwh", 0),
        ("capacity_kwh", -1),
        ("max_charge_power_kw", 0),
        ("max_charge_power_kw", -1),
        ("charge_efficiency", 0),
        ("charge_efficiency", -0.1),
        ("charge_efficiency", 1.01),
        ("min_energy_kwh", -1),
        ("min_energy_kwh", 36),
        ("min_energy_kwh", 37),
        ("max_energy_kwh", 41),
        ("initial_energy_kwh", 3.9),
        ("initial_energy_kwh", 36.1),
        ("required_departure_energy_kwh", -1),
        ("required_departure_energy_kwh", 36.1),
        ("required_departure_energy_kwh", 41),
        ("arrival_step", 6),
        ("arrival_step", 7),
        ("departure_step", 2),
    ],
)
def test_invalid_physical_parameters(vehicle: ElectricVehicle, field: str, value: float) -> None:
    with pytest.raises(ValueError):
        replace(vehicle, **{field: value})


@pytest.mark.parametrize(
    "field",
    [
        "capacity_kwh",
        "max_charge_power_kw",
        "charge_efficiency",
        "initial_energy_kwh",
        "min_energy_kwh",
        "max_energy_kwh",
        "required_departure_energy_kwh",
    ],
)
@pytest.mark.parametrize("value", [nan, inf, -inf, True, "1", None, 10**400])
def test_numeric_parameters_must_be_finite_reals(
    vehicle: ElectricVehicle, field: str, value: Any
) -> None:
    with pytest.raises(ValueError, match=field):
        replace(vehicle, **{field: value})


@pytest.mark.parametrize("field", ["arrival_step", "departure_step"])
@pytest.mark.parametrize("value", [-1, 1.5, 2.0, nan, inf, True, "2", None])
def test_window_indices_must_be_non_negative_integers(
    vehicle: ElectricVehicle, field: str, value: Any
) -> None:
    with pytest.raises(ValueError, match=field):
        replace(vehicle, **{field: value})


@pytest.mark.parametrize("index", [-1, 1.5, 2.0, nan, inf, True, "2", None])
def test_connection_query_rejects_invalid_indices(vehicle: ElectricVehicle, index: Any) -> None:
    with pytest.raises(ValueError, match="step_index"):
        vehicle.is_connected(index)


@pytest.mark.parametrize("index", [-1, 1.5, True])
def test_step_rejects_invalid_indices(vehicle: ElectricVehicle, index: Any) -> None:
    with pytest.raises(ValueError, match="step_index"):
        vehicle.step(current_energy_kwh=10, step_index=index, dt_hours=0.25)


@pytest.mark.parametrize("field", ["current_energy_kwh", "charge_power_kw"])
@pytest.mark.parametrize("value", [nan, inf, -inf, True, "1", None, 10**400])
def test_step_inputs_must_be_finite_reals(vehicle: ElectricVehicle, field: str, value: Any) -> None:
    kwargs = {"current_energy_kwh": 10, "step_index": 2, "dt_hours": 0.25, field: value}
    with pytest.raises(ValueError, match=field):
        vehicle.step(**kwargs)


def test_zero_target_below_minimum_operating_energy_is_allowed(vehicle: ElectricVehicle) -> None:
    model = replace(vehicle, required_departure_energy_kwh=0)
    result = model.simulate(charge_power_schedule_kw=[0, 0, 0, 0, 0, 0], dt_hours=0.25)
    assert result.departure_energy_kwh == 10
    assert model.remaining_required_energy_kwh(4) == 0


def test_no_mutation_of_vehicle_schedule_or_results(vehicle: ElectricVehicle) -> None:
    plan = [0.0, 0.0, 5.0, 5.0, 5.0, 5.0]
    result = vehicle.simulate(charge_power_schedule_kw=plan, dt_hours=0.25)
    assert vehicle.initial_energy_kwh == 10
    assert plan == [0, 0, 5, 5, 5, 5]
    plan[2] = 0
    assert result.steps[2].charge_power_kw == 5
    assert isinstance(result.energies_kwh, tuple)
    assert isinstance(result.states_of_charge, tuple)
    assert isinstance(result.steps, tuple)
    with pytest.raises(FrozenInstanceError):
        result.dt_hours = 1  # type: ignore[misc]
    with pytest.raises(FrozenInstanceError):
        result.steps[2].next_energy_kwh = 0  # type: ignore[misc]
    with pytest.raises(FrozenInstanceError):
        vehicle.initial_energy_kwh = 0  # type: ignore[misc]


def test_energy_calculation_overflow_is_rejected(vehicle: ElectricVehicle) -> None:
    with pytest.raises(InfeasibleEVAction, match="overflowed"):
        vehicle.step(current_energy_kwh=10, step_index=2, charge_power_kw=8, dt_hours=1e308)


def test_grid_energy_deficit_overflow_is_rejected(vehicle: ElectricVehicle) -> None:
    model = replace(vehicle, charge_efficiency=1e-320)
    with pytest.raises(InfeasibleEVAction, match="overflowed"):
        model.minimum_grid_charge_energy_kwh(10)
