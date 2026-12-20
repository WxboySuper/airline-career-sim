import type { AircraftInstance, AircraftType } from "@airline-career-sim/shared";

/**
 * Aircraft condition at or below this value (0 to 100 scale) produces an operational readiness
 * warning. Matches the placeholder critical condition line used by operations catch-up.
 */
export const AIRCRAFT_LOW_CONDITION_THRESHOLD = 20;

const CONDITION_CANCELLATION_RISK_PER_POINT = 0.002;
const RELIABILITY_CANCELLATION_RISK_PER_POINT = 0.001;

type ReadinessAircraft = Pick<
  AircraftInstance,
  "condition" | "reliabilityModifier" | "maintenanceStatus"
>;

type ReadinessAircraftType = Pick<AircraftType, "reliabilityRating">;

/** Machine-readable reason a scheduled aircraft is warned or blocked. */
export type AircraftReadinessReasonCode = "low-condition" | "grounded" | "in-maintenance";

/** Overall operational readiness of one aircraft for scheduled service. */
export type AircraftReadinessStatus = "ready" | "ready-with-warning" | "blocked";

type AircraftReadinessBase = {
  /** Type reliability plus the instance modifier, clamped to 0-100. */
  effectiveReliability: number;
  /** Mechanical cancellation risk for one scheduled flight from condition and reliability. */
  cancellationRisk: number;
};

/** Result of evaluating one aircraft instance and its type for scheduled operations. */
export type AircraftReadinessResult =
  | (AircraftReadinessBase & {
      status: "ready";
      /** The aircraft may be scheduled. */
      schedulable: true;
      reasonCode: null;
      reason: null;
    })
  | (AircraftReadinessBase & {
      status: "ready-with-warning";
      /** The aircraft may be scheduled despite the warning. */
      schedulable: true;
      reasonCode: "low-condition";
      reason: string;
      /** Cancellation risk added by this aircraft's condition over a condition-100 aircraft. */
      addedCancellationRisk: number;
    })
  | (AircraftReadinessBase & {
      status: "blocked";
      /** The aircraft may not be scheduled until maintenance clears. */
      schedulable: false;
      reasonCode: "grounded" | "in-maintenance";
      reason: string;
    });

/**
 * Checks whether a maintenance status blocks scheduled operations.
 *
 * Only grounded and in-maintenance aircraft are refused scheduling. Low condition alone never
 * blocks scheduling.
 *
 * @param maintenanceStatus - Maintenance status of the aircraft instance.
 * @returns True when the aircraft is grounded or in maintenance.
 */
export const isAircraftMaintenanceBlocked = (
  maintenanceStatus: AircraftInstance["maintenanceStatus"]
): boolean => maintenanceStatus === "grounded" || maintenanceStatus === "in-maintenance";

/**
 * Calculates an aircraft's effective reliability for simulation.
 *
 * @param aircraft - Aircraft instance fields including condition and reliability modifier.
 * @param aircraftType - Aircraft type fields including base reliability rating.
 * @returns Effective reliability clamped to the 0 to 100 score range.
 */
export const calculateAircraftEffectiveReliability = (
  aircraft: ReadinessAircraft,
  aircraftType: ReadinessAircraftType
): number => clampScore(aircraftType.reliabilityRating + aircraft.reliabilityModifier);

/**
 * Calculates mechanical cancellation risk for one scheduled flight.
 *
 * Risk rises as condition and effective reliability fall.
 *
 * @param aircraft - Aircraft instance fields including condition and reliability modifier.
 * @param aircraftType - Aircraft type fields including base reliability rating.
 * @returns Cancellation probability from 0 upward, with 0.3 as the worst-case score value.
 */
export const calculateAircraftCancellationRisk = (
  aircraft: ReadinessAircraft,
  aircraftType: ReadinessAircraftType
): number => {
  const conditionRisk = calculateConditionCancellationRisk(aircraft.condition);
  const reliabilityRisk =
    (100 - calculateAircraftEffectiveReliability(aircraft, aircraftType)) *
    RELIABILITY_CANCELLATION_RISK_PER_POINT;
  return conditionRisk + reliabilityRisk;
};

/**
 * Evaluates whether an aircraft is operationally ready for scheduled service.
 *
 * Grounded and in-maintenance aircraft are blocked. An available aircraft with very low condition
 * remains schedulable but returns a warning, a reason, and the cancellation risk added by its
 * condition. Other maintenance statuses do not block scheduling.
 *
 * @param aircraft - Aircraft instance fields including condition, modifier, and maintenance status.
 * @param aircraftType - Aircraft type fields including base reliability rating.
 * @returns The readiness status, reasons, effective reliability, and cancellation risk.
 */
export const evaluateAircraftReadiness = (
  aircraft: ReadinessAircraft,
  aircraftType: ReadinessAircraftType
): AircraftReadinessResult => {
  const effectiveReliability = calculateAircraftEffectiveReliability(aircraft, aircraftType);
  const cancellationRisk = calculateAircraftCancellationRisk(aircraft, aircraftType);

  if (aircraft.maintenanceStatus === "grounded") {
    return {
      status: "blocked",
      schedulable: false,
      reasonCode: "grounded",
      reason: "Aircraft is grounded and cannot be scheduled.",
      effectiveReliability,
      cancellationRisk
    };
  }

  if (aircraft.maintenanceStatus === "in-maintenance") {
    return {
      status: "blocked",
      schedulable: false,
      reasonCode: "in-maintenance",
      reason: "Aircraft is in maintenance and cannot be scheduled.",
      effectiveReliability,
      cancellationRisk
    };
  }

  if (aircraft.condition <= AIRCRAFT_LOW_CONDITION_THRESHOLD) {
    const conditionScore = clampScore(aircraft.condition);
    return {
      status: "ready-with-warning",
      schedulable: true,
      reasonCode: "low-condition",
      reason: `Aircraft condition is ${conditionScore}/100; very low condition raises cancellation risk.`,
      effectiveReliability,
      cancellationRisk,
      addedCancellationRisk: calculateConditionCancellationRisk(aircraft.condition)
    };
  }

  return {
    status: "ready",
    schedulable: true,
    reasonCode: null,
    reason: null,
    effectiveReliability,
    cancellationRisk
  };
};

const calculateConditionCancellationRisk = (condition: number): number =>
  (100 - clampScore(condition)) * CONDITION_CANCELLATION_RISK_PER_POINT;

const clampScore = (value: number): number => Math.max(0, Math.min(100, value));
