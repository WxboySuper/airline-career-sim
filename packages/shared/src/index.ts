import { z, type RefinementCtx } from "zod";

export * from "./saveRepository";

export const productName = "Airline Career Simulator";

export type HealthResponse = {
  ok: true;
  service: typeof productName;
};

export type Brand<TValue, TBrand extends string> = TValue & {
  readonly __brand: TBrand;
};

export type UserId = z.infer<typeof userIdSchema>;
export type AirlineId = z.infer<typeof airlineIdSchema>;
export type AirportId = z.infer<typeof airportIdSchema>;
export type AircraftManufacturerId = z.infer<typeof aircraftManufacturerIdSchema>;
export type AircraftTypeId = z.infer<typeof aircraftTypeIdSchema>;
export type AircraftInstanceId = z.infer<typeof aircraftInstanceIdSchema>;
export type RouteId = z.infer<typeof routeIdSchema>;
export type ScheduleId = z.infer<typeof scheduleIdSchema>;
export type FlightId = z.infer<typeof flightIdSchema>;
export type ContractId = z.infer<typeof contractIdSchema>;
export type ObjectiveId = z.infer<typeof objectiveIdSchema>;
export type ObjectiveProgressId = z.infer<typeof objectiveProgressIdSchema>;
export type InboxMessageId = z.infer<typeof inboxMessageIdSchema>;
export type ReportId = z.infer<typeof reportIdSchema>;
export type SaveId = z.infer<typeof saveIdSchema>;
export type FeatureUnlockId = z.infer<typeof featureUnlockIdSchema>;
export type FounderId = z.infer<typeof founderIdSchema>;

/**
 * Creates a Zod schema for a branded string ID with a specific prefix.
 *
 * @param prefix - The prefix required for the ID (e.g., "user", "airline").
 * @returns A Zod string schema with regex validation and branding.
 */
const brandedIdSchema = <TBrand extends string>(prefix: string) =>
  z
    .string()
    .regex(new RegExp(`^${prefix}:[a-z0-9][a-z0-9-]*$`))
    .brand<TBrand>();

export const userIdSchema = brandedIdSchema<"UserId">("user");
export const airlineIdSchema = brandedIdSchema<"AirlineId">("airline");
export const airportIdSchema = brandedIdSchema<"AirportId">("airport");
export const aircraftManufacturerIdSchema =
  brandedIdSchema<"AircraftManufacturerId">("manufacturer");
export const aircraftTypeIdSchema = brandedIdSchema<"AircraftTypeId">("aircraft-type");
export const aircraftInstanceIdSchema = brandedIdSchema<"AircraftInstanceId">("aircraft");
export const routeIdSchema = brandedIdSchema<"RouteId">("route");
export const scheduleIdSchema = brandedIdSchema<"ScheduleId">("schedule");
export const flightIdSchema = brandedIdSchema<"FlightId">("flight");
export const contractIdSchema = brandedIdSchema<"ContractId">("contract");
export const objectiveIdSchema = brandedIdSchema<"ObjectiveId">("objective");
export const objectiveProgressIdSchema =
  brandedIdSchema<"ObjectiveProgressId">("objective-progress");
export const inboxMessageIdSchema = brandedIdSchema<"InboxMessageId">("message");
export const reportIdSchema = brandedIdSchema<"ReportId">("report");
export const saveIdSchema = brandedIdSchema<"SaveId">("save");
export const featureUnlockIdSchema = brandedIdSchema<"FeatureUnlockId">("unlock");
export const founderIdSchema = brandedIdSchema<"FounderId">("founder");

const scoreSchema = z.number().int().min(0).max(100);
/** Continuous 0-100 physical condition score; wear accumulates fractionally between flights. */
const conditionScoreSchema = z.number().min(0).max(100);
const positiveMoneySchema = z.number().int().nonnegative();
const moneySchema = z.number().int();
const isoDateTimeSchema = z.iso.datetime({ offset: true });
const minutesSchema = z.number().int().nonnegative();

export const careerPhaseSchema = z.enum([
  "founder-operator",
  "scheduled-commuter",
  "regional-partner",
  "affiliate-growth",
  "independence-path",
  "self-sufficient-regional",
  "national-expansion"
]);
export type CareerPhase = z.infer<typeof careerPhaseSchema>;

export const difficultySchema = z.preprocess(
  (val) => (val === "relaxed" ? "easy" : val),
  z.enum(["easy", "standard", "hard", "realistic"])
);
export type Difficulty = z.infer<typeof difficultySchema>;

/**
 * Defines a preset difficulty configuration for a save game.
 *
 * `maintenanceForgiveness` and `reputationForgiveness` use a sign convention
 * where positive integers = more forgiving, and negative integers = harsher.
 * Units are game-specific forgiveness points.
 */
export const difficultyPresetSchema = z.object({
  id: difficultySchema,
  displayName: z.string().min(1),
  startingCash: positiveMoneySchema,
  maintenanceForgiveness: z.number().int(),
  fuelCostMultiplier: z.number().positive(),
  reputationForgiveness: z.number().int()
});
export type DifficultyPreset = z.infer<typeof difficultyPresetSchema>;

export const featureUnlockSchema = z.object({
  id: featureUnlockIdSchema,
  name: z.string().min(1),
  description: z.string().min(1),
  actId: z.string().min(1).optional(),
  category: z
    .enum(["workspace", "operations", "progression", "contracts", "finance", "maintenance"])
    .optional(),
  initiallyAvailable: z.boolean().optional(),
  unlockOrder: z.number().int().nonnegative().optional(),
  unlockedAt: isoDateTimeSchema.optional(),
  sourceObjectiveId: objectiveIdSchema.optional()
});
export type FeatureUnlock = z.infer<typeof featureUnlockSchema>;

export const actMetadataSchema = z.object({
  id: z.string().min(1),
  displayName: z.string().min(1),
  shortDescription: z.string().min(1),
  longDescription: z.string().min(1),
  startingFeatureUnlockIds: z.array(featureUnlockIdSchema),
  completionCriteriaSummary: z.string().min(1),
  transitionTarget: z.object({
    actId: z.string().min(1),
    displayName: z.string().min(1)
  })
});
export type ActMetadata = z.infer<typeof actMetadataSchema>;

export const simulationPaceSchema = z.object({
  id: z.enum(["manual", "slow", "standard", "fast"]),
  displayName: z.string().min(1),
  realMinutesPerGameDay: z.number().positive(),
  catchUpEnabled: z.boolean(),
  catchUpCapGameDays: z.number().int().positive().optional()
});
export type SimulationPace = z.infer<typeof simulationPaceSchema>;

export const airlineStatusSchema = z.enum(["forming", "active", "paused", "retired"]);
export type AirlineStatus = z.infer<typeof airlineStatusSchema>;

/** Preset identifiers for an airline's primary livery color. */
export const liveryColorIdSchema = z.enum([
  "cobalt",
  "azure",
  "teal",
  "jade",
  "pine",
  "violet",
  "plum",
  "magenta"
]);
export type LiveryColorId = z.infer<typeof liveryColorIdSchema>;

/** Preset identifiers for the original SVG mark painted on an airline's tail. */
export const tailEmblemIdSchema = z.enum([
  "north-star",
  "cedar",
  "current",
  "ridge",
  "orbit",
  "beacon",
  "kite",
  "flint"
]);
export type TailEmblemId = z.infer<typeof tailEmblemIdSchema>;

/** Optional visual identity chosen when the player founds an airline. */
export const airlineLiverySchema = z.object({
  colorId: liveryColorIdSchema,
  emblemId: tailEmblemIdSchema
});
export type AirlineLivery = z.infer<typeof airlineLiverySchema>;

/** Default livery used for new careers and for older saves without a saved livery. */
export const DEFAULT_AIRLINE_LIVERY: AirlineLivery = {
  colorId: "cobalt",
  emblemId: "north-star"
};

export const airlineIdentitySchema = z.object({
  id: airlineIdSchema,
  name: z.string().min(1),
  shortName: z.string().min(1),
  callsign: z.string().min(1),
  code: z.string().min(2).max(3),
  founderName: z.string().min(1),
  foundedAt: isoDateTimeSchema,
  homeAirportId: airportIdSchema,
  primaryMarketArea: z.string().min(1),
  brandingSeed: z.string().min(1).optional(),
  /** Player-chosen visual identity; omitted on saves created before liveries existed. */
  livery: airlineLiverySchema.optional(),
  status: airlineStatusSchema
});
export type AirlineIdentity = z.infer<typeof airlineIdentitySchema>;

export const founderProfileSchema = z.object({
  id: founderIdSchema,
  name: z.string().min(1),
  backgroundArchetype: z.string().min(1).optional(),
  reputationModifier: z.number().int().default(0),
  financeModifier: z.number().int().default(0)
});
export type FounderProfile = z.infer<typeof founderProfileSchema>;

export const simulationConfigSchema = z.object({
  simulationPaceId: simulationPaceSchema.shape.id,
  difficulty: difficultySchema,
  createdAt: isoDateTimeSchema,
  lastPlayedAt: isoDateTimeSchema,
  currentGameTime: isoDateTimeSchema,
  paused: z.boolean()
});
export type SimulationConfig = z.infer<typeof simulationConfigSchema>;

export const storyStateSchema = z.object({
  currentAct: z.string().min(1),
  currentChapter: z.string().min(1),
  flags: z.array(z.string().min(1)).default([]),
  majorDecisions: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        decidedAt: isoDateTimeSchema.optional(),
        notes: z.string().min(1).optional()
      })
    )
    .default([]),
  partnerRelationships: z
    .array(
      z.object({
        partnerId: z.string().min(1),
        status: z.string().min(1),
        trust: scoreSchema
      })
    )
    .default([])
});
export type StoryState = z.infer<typeof storyStateSchema>;

export const rawAirportEntrySchema = z.object({
  icao: z.string().min(3).max(4),
  iata: z.string().min(3).max(3).optional(),
  name: z.string().min(1),
  city: z.string().min(1),
  state: z.string().optional(),
  country: z.string().min(1),
  elevationFeet: z.number().int().optional(),
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
  timezone: z.string().min(1)
});
export type RawAirportEntry = z.infer<typeof rawAirportEntrySchema>;

export const rawAirportSchema = z.record(z.string().min(3), rawAirportEntrySchema);
export type RawAirportSource = z.infer<typeof rawAirportSchema>;

export const airportClassSchema = z.enum([
  "airstrip",
  "community",
  "regional",
  "commercial",
  "major",
  "global-gateway"
]);
export type AirportClass = z.infer<typeof airportClassSchema>;

export const runwayClassSchema = z.enum(["short", "standard", "regional", "mainline", "heavy"]);
export type RunwayClass = z.infer<typeof runwayClassSchema>;

export const curatedAirportSchema = rawAirportEntrySchema.extend({
  id: airportIdSchema,
  airportClass: airportClassSchema,
  startingAirportEligible: z.boolean(),
  localDemandRating: scoreSchema,
  businessDemandRating: scoreSchema,
  leisureDemandRating: scoreSchema,
  hubPotential: scoreSchema,
  gateCapacity: z.number().int().nonnegative(),
  slotPressure: scoreSchema,
  feeLevel: scoreSchema,
  commercialViability: scoreSchema,
  runwayClass: runwayClassSchema,
  partnerPresence: scoreSchema,
  competitorPresence: scoreSchema,
  region: z.string().min(1),
  marketGroup: z.string().min(1),
  notes: z.string().optional(),
  manualOverrides: z.array(z.string()).default([])
});
export type CuratedAirport = z.infer<typeof curatedAirportSchema>;

export const aircraftManufacturerSchema = z.object({
  id: aircraftManufacturerIdSchema,
  name: z.string().min(1),
  designPhilosophy: z.string().min(1),
  strengthTags: z.array(z.string().min(1)),
  weaknessTags: z.array(z.string().min(1)),
  supportQuality: scoreSchema,
  typicalCostProfile: z.enum(["budget", "balanced", "premium"]),
  typicalReliabilityProfile: z.enum(["fragile", "standard", "rugged"])
});
export type AircraftManufacturer = z.infer<typeof aircraftManufacturerSchema>;

export const aircraftCategorySchema = z.enum([
  "founder",
  "commuter",
  "small-regional-turboprop",
  "large-regional-turboprop",
  "small-regional-jet",
  "large-regional-jet",
  "crossover-jet"
]);
export type AircraftCategory = z.infer<typeof aircraftCategorySchema>;

export const partnerCompatibilitySchema = z.enum(["none", "eligible", "preferred", "required"]);
export type PartnerCompatibility = z.infer<typeof partnerCompatibilitySchema>;

export const aircraftTypeSchema = z.object({
  id: aircraftTypeIdSchema,
  manufacturerId: aircraftManufacturerIdSchema,
  name: z.string().min(1),
  modelCode: z.string().min(1),
  category: aircraftCategorySchema,
  family: z.string().min(1),
  capacity: z.number().int().positive(),
  rangeNm: z.number().int().positive(),
  cruiseSpeedKtas: z.number().int().positive(),
  fuelBurnRating: scoreSchema,
  operatingCostRating: scoreSchema,
  maintenanceCostRating: scoreSchema,
  reliabilityRating: scoreSchema,
  comfortRating: scoreSchema,
  cargoStorageRating: scoreSchema,
  airportRunwayRequirement: runwayClassSchema,
  turnTimeMinutes: minutesSchema,
  purchasePrice: positiveMoneySchema,
  monthlyLeasePrice: positiveMoneySchema,
  deliveryTimeDays: z.number().int().nonnegative(),
  partnerCompatibility: partnerCompatibilitySchema,
  /** Whether the aircraft is legally or operationally permitted for ACT 1 operations. */
  act1Allowed: z.boolean().default(false),
  /** Flag for starter/introductory aircraft available at the beginning of the game. */
  starterAircraft: z.boolean().default(false),
  /**
   * Initial physical state and wear-and-tear profile for starter aircraft.
   * - `ageYears` / `flightHours`: Non-negative numbers.
   * - `cycles`: Non-negative integer.
   * - `condition` / `cabinCondition`: References {@link scoreSchema} (0-100).
   * - `reliabilityModifier`: Integer offset between -50 and 50.
   */
  starterProfile: z
    .object({
      ageYears: z.number().nonnegative(),
      flightHours: z.number().nonnegative(),
      cycles: z.number().int().nonnegative(),
      condition: conditionScoreSchema,
      cabinCondition: conditionScoreSchema,
      reliabilityModifier: z.number().int().min(-50).max(50)
    })
    .optional(),
  notes: z.string().optional()
});
export type AircraftType = z.infer<typeof aircraftTypeSchema>;

export const acquisitionTypeSchema = z.enum([
  "starting-aircraft",
  "new-purchase",
  "used-purchase",
  "operating-lease",
  "wet-lease",
  "finance-lease",
  "partner-owned",
  "partner-financed"
]);
export type AcquisitionType = z.infer<typeof acquisitionTypeSchema>;

const isPartnerAcquisitionType = (acquisitionType: AcquisitionType) =>
  acquisitionType === "partner-owned" || acquisitionType === "partner-financed";

const legalOwnerSchema = z.enum(["player-airline", "lessor", "partner-airline"]);
const paymentResponsiblePartySchema = z.enum([
  "player-airline",
  "partner-airline",
  "shared",
  "none"
]);
type LegalOwner = z.infer<typeof legalOwnerSchema>;
type PaymentResponsibleParty = z.infer<typeof paymentResponsiblePartySchema>;

type AcquisitionRule = {
  allowedLegalOwners?: readonly LegalOwner[];
  allowedPaymentResponsibleParties?: readonly PaymentResponsibleParty[];
  requiresPositiveUpfrontCost?: boolean;
  monthlyPayment?: "positive" | "zero";
  separation?: {
    canBeRetainedAfterSeparation: boolean;
    mustReturnOnSeparation: boolean;
  };
};

/** Per-acquisition-type consistency rules for costs, ownership, and separation flags. */
const acquisitionRules: Record<AcquisitionType, AcquisitionRule> = {
  "starting-aircraft": {
    allowedLegalOwners: ["player-airline"],
    allowedPaymentResponsibleParties: ["player-airline"],
    requiresPositiveUpfrontCost: true,
    monthlyPayment: "zero",
    separation: { canBeRetainedAfterSeparation: true, mustReturnOnSeparation: false }
  },
  "new-purchase": {
    allowedLegalOwners: ["player-airline"],
    allowedPaymentResponsibleParties: ["player-airline"],
    requiresPositiveUpfrontCost: true,
    monthlyPayment: "zero",
    separation: { canBeRetainedAfterSeparation: true, mustReturnOnSeparation: false }
  },
  "used-purchase": {
    allowedLegalOwners: ["player-airline"],
    allowedPaymentResponsibleParties: ["player-airline"],
    requiresPositiveUpfrontCost: true,
    monthlyPayment: "zero",
    separation: { canBeRetainedAfterSeparation: true, mustReturnOnSeparation: false }
  },
  "operating-lease": {
    allowedLegalOwners: ["lessor"],
    allowedPaymentResponsibleParties: ["player-airline"],
    monthlyPayment: "positive",
    separation: { canBeRetainedAfterSeparation: false, mustReturnOnSeparation: true }
  },
  "wet-lease": {
    allowedLegalOwners: ["lessor"],
    allowedPaymentResponsibleParties: ["player-airline"],
    monthlyPayment: "positive",
    separation: { canBeRetainedAfterSeparation: false, mustReturnOnSeparation: true }
  },
  "finance-lease": {
    allowedLegalOwners: ["player-airline"],
    allowedPaymentResponsibleParties: ["player-airline"],
    monthlyPayment: "positive",
    separation: { canBeRetainedAfterSeparation: true, mustReturnOnSeparation: false }
  },
  "partner-owned": {
    allowedLegalOwners: ["partner-airline"],
    allowedPaymentResponsibleParties: ["partner-airline", "shared", "none"]
  },
  "partner-financed": {}
};

type OwnershipSemantics = {
  acquisitionType: AcquisitionType;
  legalOwner: LegalOwner;
  paymentResponsibleParty: PaymentResponsibleParty;
  monthlyPayment: number;
  canBeRetainedAfterSeparation: boolean;
  mustReturnOnSeparation: boolean;
};

/**
 * Validates ownership, payment responsibility, and separation metadata for an acquisition type.
 *
 * @param value - Ownership metadata to validate.
 * @param ctx - Zod refinement context used to report actionable issues.
 */
const validateOwnershipSemantics = (value: OwnershipSemantics, ctx: RefinementCtx) => {
  const rule = acquisitionRules[value.acquisitionType];

  if (
    rule.allowedLegalOwners &&
    !rule.allowedLegalOwners.some((owner) => owner === value.legalOwner)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["legalOwner"],
      message:
        `${value.acquisitionType} requires legalOwner to be one of: ` +
        `${rule.allowedLegalOwners.join(", ")}.`
    });
  }

  if (
    rule.allowedPaymentResponsibleParties &&
    !rule.allowedPaymentResponsibleParties.some((party) => party === value.paymentResponsibleParty)
  ) {
    ctx.addIssue({
      code: "custom",
      path: ["paymentResponsibleParty"],
      message:
        `${value.acquisitionType} requires paymentResponsibleParty to be one of: ` +
        `${rule.allowedPaymentResponsibleParties.join(", ")}.`
    });
  }

  if (rule.separation) {
    if (value.canBeRetainedAfterSeparation !== rule.separation.canBeRetainedAfterSeparation) {
      ctx.addIssue({
        code: "custom",
        path: ["canBeRetainedAfterSeparation"],
        message:
          `${value.acquisitionType} requires canBeRetainedAfterSeparation to be ` +
          `${rule.separation.canBeRetainedAfterSeparation}.`
      });
    }
    if (value.mustReturnOnSeparation !== rule.separation.mustReturnOnSeparation) {
      ctx.addIssue({
        code: "custom",
        path: ["mustReturnOnSeparation"],
        message:
          `${value.acquisitionType} requires mustReturnOnSeparation to be ` +
          `${rule.separation.mustReturnOnSeparation}.`
      });
    }
  }

  if (value.canBeRetainedAfterSeparation && value.mustReturnOnSeparation) {
    ctx.addIssue({
      code: "custom",
      path: ["mustReturnOnSeparation"],
      message: "Aircraft cannot be both retained and returned on separation."
    });
  }

  if (value.paymentResponsibleParty === "none" && value.monthlyPayment > 0) {
    ctx.addIssue({
      code: "custom",
      path: ["paymentResponsibleParty"],
      message: "Monthly payments require a responsible party."
    });
  }
};

/**
 * Schema for aircraft acquisition options.
 *
 * Models the various ways an aircraft can be acquired (purchase, lease, partner-financed, etc.).
 * Describes key fields and their relationships:
 * - `legalOwner`: Who legally owns the aircraft (player, lessor, or partner) and must match the
 *   acquisition type.
 * - `paymentResponsibleParty`: Who is responsible for monthly payments and must match the
 *   acquisition type and payment amount.
 * - `operationalControl`: Who has control over scheduling and operations.
 * - `partnerId` / `partnerContractId`: References for partner-connected ownership.
 * - `restrictedToContractIds`: List of contract IDs the aircraft is restricted to (defaults to []).
 * - `canBeRetainedAfterSeparation`: Whether the player keeps the aircraft after partner separation.
 * - `mustReturnOnSeparation`: Whether the aircraft must be returned upon separation.
 * - `buyoutPrice`: Optional cost to buy out a lease or partner share.
 *
 * Purchases require a positive upfront cost and no monthly payment. Leases require a positive
 * monthly payment. Separation flags must not contradict each other.
 *
 * Defines the {@link AcquisitionOption} type via `z.infer`.
 */
export const acquisitionOptionSchema = z
  .object({
    acquisitionType: acquisitionTypeSchema,
    upfrontCost: positiveMoneySchema,
    monthlyPayment: positiveMoneySchema,
    deliveryTimeDays: z.number().int().nonnegative(),
    condition: conditionScoreSchema.optional(),
    cabinCondition: conditionScoreSchema.optional(),
    reliabilityModifier: z.number().int().min(-50).max(50).optional(),
    legalOwner: legalOwnerSchema,
    paymentResponsibleParty: paymentResponsiblePartySchema,
    operationalControl: z.enum(["player-airline", "partner-airline", "shared"]),
    partnerId: z.string().min(1).optional(),
    partnerContractId: contractIdSchema.optional(),
    restrictedToContractIds: z.array(contractIdSchema).default([]),
    canBeRetainedAfterSeparation: z.boolean(),
    buyoutPrice: positiveMoneySchema.optional(),
    mustReturnOnSeparation: z.boolean()
  })
  .superRefine((option, ctx) => {
    if (isPartnerAcquisitionType(option.acquisitionType) && !option.partnerId) {
      ctx.addIssue({
        code: "custom",
        path: ["partnerId"],
        message: "Partner acquisitions require a partnerId."
      });
    }

    const rule = acquisitionRules[option.acquisitionType];
    if (rule.requiresPositiveUpfrontCost && option.upfrontCost <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["upfrontCost"],
        message: `${option.acquisitionType} requires a positive upfrontCost.`
      });
    }

    if (rule.monthlyPayment === "positive" && option.monthlyPayment <= 0) {
      ctx.addIssue({
        code: "custom",
        path: ["monthlyPayment"],
        message: `${option.acquisitionType} requires a positive monthlyPayment.`
      });
    }

    if (rule.monthlyPayment === "zero" && option.monthlyPayment !== 0) {
      ctx.addIssue({
        code: "custom",
        path: ["monthlyPayment"],
        message:
          `${option.acquisitionType} must not include a monthlyPayment; ` +
          "use finance-lease for financed payments."
      });
    }

    validateOwnershipSemantics(option, ctx);
  });
export type AcquisitionOption = z.infer<typeof acquisitionOptionSchema>;

/**
 * Schema for the ownership metadata stored on an aircraft instance.
 *
 * Applies the same acquisition-type ownership, payment responsibility, and separation rules as
 * {@link acquisitionOptionSchema}.
 */
export const ownershipControlSchema = z
  .object({
    acquisitionType: acquisitionTypeSchema,
    legalOwner: legalOwnerSchema,
    paymentResponsibleParty: paymentResponsiblePartySchema,
    operationalControl: z.enum(["player-airline", "partner-airline", "shared"]),
    partnerId: z.string().min(1).optional(),
    partnerContractId: contractIdSchema.optional(),
    restrictedToContractIds: z.array(contractIdSchema).default([]),
    canBeRetainedAfterSeparation: z.boolean(),
    buyoutPrice: positiveMoneySchema.optional(),
    mustReturnOnSeparation: z.boolean()
  })
  .superRefine((ownership, ctx) => {
    if (isPartnerAcquisitionType(ownership.acquisitionType) && !ownership.partnerId) {
      ctx.addIssue({
        code: "custom",
        path: ["partnerId"],
        message: "Partner ownership requires a partnerId."
      });
    }

    validateOwnershipSemantics({ ...ownership, monthlyPayment: 0 }, ctx);
  });
export type OwnershipControl = z.infer<typeof ownershipControlSchema>;

export const aircraftInstanceSchema = z.object({
  id: aircraftInstanceIdSchema,
  aircraftTypeId: aircraftTypeIdSchema,
  registration: z.string().min(1),
  ageYears: z.number().nonnegative(),
  flightHours: z.number().nonnegative(),
  cycles: z.number().int().nonnegative(),
  condition: conditionScoreSchema,
  cabinCondition: conditionScoreSchema,
  reliabilityModifier: z.number().min(-50).max(50),
  maintenanceStatus: z.enum([
    "available",
    "inspection-due",
    "maintenance-due",
    "in-maintenance",
    "grounded"
  ]),
  ownership: ownershipControlSchema,
  monthlyPayment: positiveMoneySchema,
  residualValue: positiveMoneySchema,
  assignedBase: airportIdSchema,
  assignedScheduleId: scheduleIdSchema.optional(),
  contractRestrictions: z.array(contractIdSchema).default([])
});
export type AircraftInstance = z.infer<typeof aircraftInstanceSchema>;

export const airlineSchema = airlineIdentitySchema.extend({
  currentPhase: careerPhaseSchema,
  cash: moneySchema,
  reputation: scoreSchema,
  credibility: scoreSchema,
  reliability: scoreSchema,
  operationalTrust: scoreSchema,
  difficulty: difficultySchema,
  simulationPaceId: simulationPaceSchema.shape.id,
  createdAt: isoDateTimeSchema,
  lastSimulatedAt: isoDateTimeSchema,
  featureUnlocks: z.array(featureUnlockIdSchema),
  activeTrackedObjectiveId: objectiveIdSchema.optional(),
  aircraftIds: z.array(aircraftInstanceIdSchema),
  routeIds: z.array(routeIdSchema),
  contractIds: z.array(contractIdSchema),
  objectiveProgressIds: z.array(objectiveProgressIdSchema)
});
export type Airline = z.infer<typeof airlineSchema>;

export const demandSummarySchema = z.object({
  localDemand: scoreSchema,
  businessDemand: scoreSchema,
  leisureDemand: scoreSchema,
  connectingDemand: scoreSchema
});
export type DemandSummary = z.infer<typeof demandSummarySchema>;

export const routeMarketPlaceholderSchema = z.object({
  localPassengerInterest: scoreSchema,
  businessTravelShare: scoreSchema.optional(),
  leisureTravelShare: scoreSchema.optional(),
  demandConfidence: scoreSchema,
  notes: z.string().min(1).optional(),
  marketSource: z.string().min(1)
});
export type RouteMarketPlaceholder = z.infer<typeof routeMarketPlaceholderSchema>;

export const routeSchema = z.object({
  id: routeIdSchema,
  airlineId: airlineIdSchema,
  originAirportId: airportIdSchema,
  destinationAirportId: airportIdSchema,
  distanceNm: z.number().positive(),
  status: z.enum(["planned", "active", "suspended", "closed"]),
  routeType: z.enum(["scheduled", "private_contract", "partner", "charter", "training"]),
  fare: positiveMoneySchema,
  demandSummary: demandSummarySchema,
  marketPlaceholder: routeMarketPlaceholderSchema,
  frequencySummary: z.object({
    weeklyRoundTrips: z.number().int().nonnegative(),
    targetDailyFrequency: z.number().nonnegative()
  }),
  assignedScheduleIds: z.array(scheduleIdSchema),
  performanceHistory: z.array(
    z.object({
      periodStart: isoDateTimeSchema,
      periodEnd: isoDateTimeSchema,
      passengers: z.number().int().nonnegative(),
      revenue: moneySchema,
      reliability: scoreSchema
    })
  ),
  relatedContractIds: z.array(contractIdSchema),
  unlockRequirements: z.array(z.string()).default([]),
  createdAt: isoDateTimeSchema
});
export type Route = z.infer<typeof routeSchema>;

export const scheduledFlightSchema = z.object({
  id: flightIdSchema,
  routeId: routeIdSchema,
  aircraftInstanceId: aircraftInstanceIdSchema,
  originAirportId: airportIdSchema,
  destinationAirportId: airportIdSchema,
  departureTimeLocal: z.string().regex(/^\d{2}:\d{2}$/),
  arrivalTimeLocal: z
    .string()
    .regex(/^\d{2}:\d{2}$/)
    .optional(),
  blockTimeMinutes: minutesSchema,
  turnTimeMinutes: minutesSchema,
  daysOfOperation: z.array(z.enum(["mon", "tue", "wed", "thu", "fri", "sat", "sun"])),
  status: z.enum(["draft", "active", "paused", "maintenance-block"]),
  warnings: z.array(z.string()).default([]),
  maintenanceBlock: z
    .object({
      startsAt: isoDateTimeSchema,
      endsAt: isoDateTimeSchema,
      reason: z.string().min(1)
    })
    .optional()
});
export type ScheduledFlight = z.infer<typeof scheduledFlightSchema>;

export const aircraftScheduleSchema = z.object({
  id: scheduleIdSchema,
  airlineId: airlineIdSchema,
  aircraftInstanceId: aircraftInstanceIdSchema,
  baseAirportId: airportIdSchema,
  flights: z.array(scheduledFlightSchema),
  status: z.enum(["draft", "active", "invalid", "paused"]),
  warnings: z.array(z.string()).default([])
});
export type AircraftSchedule = z.infer<typeof aircraftScheduleSchema>;

export const cashTransactionSchema = z.object({
  id: z.string().min(1),
  occurredAt: isoDateTimeSchema,
  amount: moneySchema,
  category: z.enum([
    "passenger-revenue",
    "contract-payout",
    "aircraft-payment",
    "maintenance",
    "fuel",
    "staff",
    "facility",
    "penalty",
    "other"
  ]),
  memo: z.string().min(1),
  relatedAircraftId: aircraftInstanceIdSchema.optional(),
  relatedContractId: contractIdSchema.optional(),
  relatedRouteId: routeIdSchema.optional(),
  flightId: flightIdSchema.optional()
});
export type CashTransaction = z.infer<typeof cashTransactionSchema>;

export const financeStateSchema = z.object({
  currentCash: moneySchema,
  startingLoanBalance: moneySchema.default(0),
  recurringObligations: z
    .array(
      z.object({
        id: z.string().min(1),
        label: z.string().min(1),
        amount: moneySchema,
        cadence: z.enum(["daily", "weekly", "monthly", "one-time"]),
        dueAt: isoDateTimeSchema.optional()
      })
    )
    .default([]),
  maintenanceReserve: moneySchema.default(0),
  transactionHistory: z.array(cashTransactionSchema).default([])
});
export type FinanceState = z.infer<typeof financeStateSchema>;

export const dailyFinancialSummarySchema = z.object({
  date: z.iso.date(),
  revenue: moneySchema,
  expenses: moneySchema,
  profitLoss: moneySchema,
  transactions: z.array(cashTransactionSchema)
});
export type DailyFinancialSummary = z.infer<typeof dailyFinancialSummarySchema>;

export const objectiveRequirementSchema = z.object({
  id: z.string().min(1),
  type: z.enum([
    "choose-route",
    "build-schedule",
    "run-operating-period",
    "carry-passengers",
    "operate-routes",
    "maintain-reliability",
    "reach-cash-reserve",
    "complete-contract",
    "review-report",
    "use-catch-up",
    "review-finance",
    "review-maintenance",
    "apply-for-certification"
  ]),
  targetValue: z.number().nonnegative().optional(),
  thresholdPercent: z.number().int().min(0).max(100).optional(),
  relatedContractId: contractIdSchema.optional(),
  relatedReportId: reportIdSchema.optional(),
  description: z.string().min(1)
});
export type ObjectiveRequirement = z.infer<typeof objectiveRequirementSchema>;

export const objectiveRewardSchema = z.object({
  cash: positiveMoneySchema.optional(),
  reputation: z.number().int().nonnegative().optional(),
  operationalTrust: z.number().int().nonnegative().optional(),
  unlockIds: z.array(featureUnlockIdSchema).default([]),
  nextObjectiveIds: z.array(objectiveIdSchema).default([])
});
export type ObjectiveReward = z.infer<typeof objectiveRewardSchema>;

export const careerObjectiveSchema = z.object({
  id: objectiveIdSchema,
  title: z.string().min(1),
  description: z.string().min(1),
  actId: z.string().min(1).optional(),
  order: z.number().int().nonnegative().optional(),
  objectiveType: z
    .enum(["main-story", "career", "private-contract", "certification", "finance", "maintenance"])
    .optional(),
  phase: careerPhaseSchema,
  requirements: z.array(objectiveRequirementSchema),
  rewards: objectiveRewardSchema,
  relatedFeatureUnlockIds: z.array(featureUnlockIdSchema).default([]),
  relatedInboxMessageIds: z.array(inboxMessageIdSchema).default([]),
  trackable: z.boolean().default(true),
  completionSummary: z.string().min(1).optional(),
  nextObjectiveId: objectiveIdSchema.optional(),
  milestoneIds: z.array(z.string().min(1)).default([]),
  visible: z.boolean()
});
export type CareerObjective = z.infer<typeof careerObjectiveSchema>;

export const objectiveProgressSchema = z.object({
  id: objectiveProgressIdSchema,
  objectiveId: objectiveIdSchema,
  status: z.enum(["locked", "available", "active", "complete", "failed"]),
  requirementProgress: z.record(z.string(), z.number().nonnegative()),
  startedAt: isoDateTimeSchema.optional(),
  completedAt: isoDateTimeSchema.optional()
});
export type ObjectiveProgress = z.infer<typeof objectiveProgressSchema>;

export const objectiveStateSchema = z.object({
  trackedObjectiveId: objectiveIdSchema.optional(),
  activeObjectiveIds: z.array(objectiveIdSchema).default([]),
  completedObjectiveIds: z.array(objectiveIdSchema).default([]),
  objectiveProgressIds: z.array(objectiveProgressIdSchema).default([]),
  actId: z.string().min(1),
  chapterId: z.string().min(1),
  storyFlags: z.array(z.string().min(1)).default([])
});
export type ObjectiveState = z.infer<typeof objectiveStateSchema>;

export const milestoneSchema = z.object({
  id: z.string().min(1),
  title: z.string().min(1),
  description: z.string().min(1),
  achievedAt: isoDateTimeSchema.optional()
});
export type Milestone = z.infer<typeof milestoneSchema>;

export const contractRequirementSchema = z.object({
  type: z.enum([
    "operate-route",
    "carry-passengers",
    "maintain-reliability",
    "aircraft-category",
    "airport-access"
  ]),
  description: z.string().min(1),
  targetValue: z.number().nonnegative().optional(),
  routeId: routeIdSchema.optional(),
  airportIds: z.array(airportIdSchema).default([]),
  aircraftCategory: aircraftCategorySchema.optional()
});
export type ContractRequirement = z.infer<typeof contractRequirementSchema>;

/**
 * Kinds of restriction a partner contract places on the airline. Each one comes from the Act 3
 * restriction mechanics in `docs/CareerStoryline.md` and `docs/Aircraft.md`.
 *
 * Reliability is not a kind here. A partner's reliability demand is a `maintain-reliability`
 * requirement on `Contract.requirements`, so the existing progress engine tracks it. Penalties
 * are not kinds here either. They live in `partnerContractPenaltySchema`.
 */
export const partnerContractRestrictionKindSchema = z.enum([
  "route-freedom",
  "aircraft-control",
  "aircraft-at-risk",
  "partner-controlled-opportunities"
]);
/** Machine-readable kind of one partner contract restriction. */
export type PartnerContractRestrictionKind = z.infer<typeof partnerContractRestrictionKindSchema>;

/**
 * One restriction a partner contract places on the airline, with player-facing wording.
 * A restriction carries no figures, so every restriction is complete as written.
 */
export const partnerContractRestrictionSchema = z
  .object({
    kind: partnerContractRestrictionKindSchema,
    label: z.string().min(3),
    detail: z.string().min(20)
  })
  .strict();
/** A validated partner contract restriction. */
export type PartnerContractRestriction = z.infer<typeof partnerContractRestrictionSchema>;

/**
 * A penalty for missing a partner contract requirement. The design does not set the penalty type
 * or size yet, so both are optional. An unset field means "not set", never zero.
 */
export const partnerContractPenaltySchema = z
  .object({
    type: z.enum(["cash", "reputation", "operational-trust"]).optional(),
    amount: z.number().int().nonnegative().optional(),
    description: z.string().min(1)
  })
  .strict();
/** A validated partner contract penalty. */
export type PartnerContractPenalty = z.infer<typeof partnerContractPenaltySchema>;

/**
 * The partner-specific terms layered on a `partner` contract. Requirements stay on
 * `Contract.requirements`, so progress tracking works without a second copy. This object holds
 * only what the requirement list cannot express: restrictions and penalties.
 *
 * `partnerId` and `offerId` link the contract to the partner and to the offer it came from.
 */
export const partnerContractTermsSchema = z
  .object({
    partnerId: brandedIdSchema<"PartnerId">("partner"),
    offerId: brandedIdSchema<"PartnerOfferId">("offer"),
    restrictions: z.array(partnerContractRestrictionSchema).min(1),
    penalties: z.array(partnerContractPenaltySchema).default([])
  })
  .strict()
  .refine(
    (terms) =>
      new Set(terms.restrictions.map((restriction) => restriction.kind)).size ===
      terms.restrictions.length,
    { message: "Each restriction kind may appear only once.", path: ["restrictions"] }
  );
/** A validated partner contract terms object. */
export type PartnerContractTerms = z.infer<typeof partnerContractTermsSchema>;

export const contractSchema = z.object({
  id: contractIdSchema,
  type: z.enum(["private", "operational", "subsidy", "partner"]),
  title: z.string().min(1),
  description: z.string().min(1).optional(),
  client: z.string().min(1),
  sender: z.string().min(1),
  actId: z.string().min(1).optional(),
  trackable: z.boolean().optional(),
  riskLevel: z.enum(["low", "moderate", "high"]).optional(),
  window: z.string().min(1).optional(),
  relatedFeatureUnlockId: featureUnlockIdSchema.optional(),
  suggestedAirportDependency: z.string().min(1).optional(),
  relatedRouteId: routeIdSchema.optional(),
  relatedAirportIds: z.array(airportIdSchema).default([]),
  requirements: z.array(contractRequirementSchema),
  /**
   * Progress per requirement, aligned by index with `requirements`. Absent means every
   * requirement is at zero. Its length must equal `requirements.length` when present.
   */
  requirementProgress: z.array(z.number().nonnegative()).optional(),
  rewards: objectiveRewardSchema,
  penalties: z.array(
    z.object({
      type: z.enum(["cash", "reputation", "operational-trust"]),
      amount: z.number().int().nonnegative(),
      description: z.string().min(1)
    })
  ),
  deadline: isoDateTimeSchema.optional(),
  status: z.enum(["offered", "active", "complete", "failed", "expired"]),
  trackableObjectiveId: objectiveIdSchema.optional(),
  partnerAircraftRequirements: z
    .object({
      allowedOwnershipTypes: z.array(acquisitionTypeSchema),
      minimumCategory: aircraftCategorySchema.optional(),
      minimumReliability: scoreSchema.optional(),
      restrictedToPartnerFlying: z.boolean()
    })
    .optional(),
  /**
   * Partner restrictions and penalties. Absent on every non-partner contract and on saves written
   * before partner terms existed, so those saves still load.
   */
  partnerTerms: partnerContractTermsSchema.optional()
});
export type Contract = z.infer<typeof contractSchema>;

export const inboxMessageSchema = z.object({
  id: inboxMessageIdSchema,
  sender: z.string().min(1),
  senderRole: z.enum([
    "co-founder",
    "advisor",
    "dispatch",
    "airport-office",
    "partner-airline",
    "system"
  ]),
  subject: z.string().min(1),
  body: z.string().min(1),
  category: z.enum(["story", "contract", "operations", "finance", "airport", "partner", "system"]),
  createdAt: isoDateTimeSchema,
  read: z.boolean(),
  archived: z.boolean(),
  trigger: z.string().min(1).optional(),
  relatedObjectiveId: objectiveIdSchema.optional(),
  relatedContractId: contractIdSchema.optional(),
  relatedRouteId: routeIdSchema.optional(),
  relatedAircraftId: aircraftInstanceIdSchema.optional(),
  storyTags: z.array(z.string().min(1)).default([]),
  actionTarget: z
    .object({
      type: z.enum([
        "open-route-planning",
        "open-schedule-board",
        "view-contract",
        "view-report",
        "view-objective",
        "view-inbox",
        "view-finance",
        "view-maintenance",
        "view-certification"
      ]),
      targetId: z.string().min(1).optional()
    })
    .optional(),
  rewardUnlockId: featureUnlockIdSchema.optional()
});
export type InboxMessage = z.infer<typeof inboxMessageSchema>;

export const inboxStateSchema = z.object({
  messageIds: z.array(inboxMessageIdSchema).default([]),
  unreadMessageIds: z.array(inboxMessageIdSchema).default([]),
  lastInboxSyncAt: isoDateTimeSchema.optional()
});
export type InboxState = z.infer<typeof inboxStateSchema>;

export const operationsReportSchema = z.object({
  id: reportIdSchema,
  reportType: z.enum(["manual-period", "catch-up", "daily-summary"]),
  createdAt: isoDateTimeSchema,
  simulatedTimeRange: z.object({
    startsAt: isoDateTimeSchema,
    endsAt: isoDateTimeSchema
  }),
  flightsOperated: z.number().int().nonnegative(),
  passengersCarried: z.number().int().nonnegative(),
  revenue: moneySchema,
  costs: moneySchema,
  profitLoss: moneySchema,
  reliability: scoreSchema,
  aircraftConditionChanges: z.array(
    z.object({
      aircraftId: aircraftInstanceIdSchema,
      conditionBefore: conditionScoreSchema,
      conditionAfter: conditionScoreSchema
    })
  ),
  contractProgress: z.array(z.string()).default([]),
  objectiveProgress: z.array(z.string()).default([]),
  warnings: z.array(z.string()).default([]),
  suggestedNextAction: z.string().min(1).optional()
});
export type OperationsReport = z.infer<typeof operationsReportSchema>;

export const saveGameSchema = z
  .object({
    id: saveIdSchema,
    userId: userIdSchema,
    founderProfile: founderProfileSchema,
    airline: airlineSchema,
    simulationConfig: simulationConfigSchema,
    currentGameTime: isoDateTimeSchema,
    lastSimulatedAt: isoDateTimeSchema,
    simulationPace: simulationPaceSchema,
    financeState: financeStateSchema,
    knownAirportIds: z.array(airportIdSchema),
    unlockedAirportIds: z.array(airportIdSchema),
    airports: z.array(curatedAirportSchema),
    aircraftManufacturers: z.array(aircraftManufacturerSchema),
    aircraftTypes: z.array(aircraftTypeSchema),
    aircraft: z.array(aircraftInstanceSchema),
    routes: z.array(routeSchema),
    schedules: z.array(aircraftScheduleSchema),
    contracts: z.array(contractSchema),
    objectives: z.array(careerObjectiveSchema),
    objectiveProgress: z.array(objectiveProgressSchema),
    milestones: z.array(milestoneSchema).default([]),
    inboxMessages: z.array(inboxMessageSchema),
    inboxState: inboxStateSchema,
    reports: z.array(operationsReportSchema),
    featureUnlocks: z.array(featureUnlockSchema),
    trackedObjectiveId: objectiveIdSchema.optional(),
    objectiveState: objectiveStateSchema,
    storyState: storyStateSchema,
    settings: z.object({
      difficulty: difficultySchema,
      simulationPaceId: simulationPaceSchema.shape.id,
      autosaveEnabled: z.boolean()
    })
  })
  .refine((save) => Date.parse(save.currentGameTime) >= Date.parse(save.airline.foundedAt), {
    message: "Game time cannot predate airline founding.",
    path: ["currentGameTime"]
  });
export type SaveGame = z.infer<typeof saveGameSchema>;

export * from "./saveEnvelope.js";
export * from "./saveRepository.js";

/** Identity and operating profile of a fictional regional partner airline. */
export const regionalPartnerSchema = z
  .object({
    id: brandedIdSchema<"PartnerId">("partner"),
    name: z.string().min(3),
    shortName: z.string().min(2),
    callsign: z.string().min(2),
    code: z.string().regex(/^[A-Z]{3}$/),
    homeAirportId: airportIdSchema,
    headquarters: z.string().min(3),
    description: z.string().min(20),
    operatingProfile: z
      .object({
        focus: z.enum(["regional-feeder"]),
        credibility: z.enum(["established"]),
        fleetScale: z.enum(["regional"]),
        relationshipTradeoff: z.string().min(20)
      })
      .strict()
  })
  .strict();

/** A validated fictional regional partner airline. */
export type RegionalPartner = z.infer<typeof regionalPartnerSchema>;

/** Kinds of benefit a regional partner offer can name. Each one comes from docs/CareerStoryline.md. */
export const regionalPartnerOfferBenefitKindSchema = z.enum([
  "funding",
  "reputation",
  "routes",
  "aircraft-access",
  "airport-access",
  "passenger-feed"
]);
/** Machine-readable kind of one partner offer benefit. */
export type RegionalPartnerOfferBenefitKind = z.infer<typeof regionalPartnerOfferBenefitKindSchema>;

/** Kinds of restriction a regional partner offer can name. Each one comes from the Act 3 restriction mechanics. */
export const regionalPartnerOfferRestrictionKindSchema = z.enum([
  "route-freedom",
  "reliability-requirements",
  "contract-penalties",
  "partner-controlled-opportunities",
  "aircraft-control",
  "aircraft-at-risk"
]);
/** Machine-readable kind of one partner offer restriction. */
export type RegionalPartnerOfferRestrictionKind = z.infer<
  typeof regionalPartnerOfferRestrictionKindSchema
>;

/** Shared wording fields for one benefit or restriction line. */
const regionalPartnerOfferTermFields = {
  label: z.string().min(3),
  detail: z.string().min(20)
};

/** One benefit the partner offers, with player-facing wording. */
export const regionalPartnerOfferBenefitSchema = z
  .object({ kind: regionalPartnerOfferBenefitKindSchema, ...regionalPartnerOfferTermFields })
  .strict();
/** A validated partner offer benefit. */
export type RegionalPartnerOfferBenefit = z.infer<typeof regionalPartnerOfferBenefitSchema>;

/** One restriction the partner offer places on the airline, with player-facing wording. */
export const regionalPartnerOfferRestrictionSchema = z
  .object({ kind: regionalPartnerOfferRestrictionKindSchema, ...regionalPartnerOfferTermFields })
  .strict();
/** A validated partner offer restriction. */
export type RegionalPartnerOfferRestriction = z.infer<typeof regionalPartnerOfferRestrictionSchema>;

/**
 * Checks that no benefit or restriction kind is listed twice in one offer.
 *
 * @param terms - Benefit or restriction lines to check.
 * @returns True when every line has a different kind.
 */
const hasUniqueKinds = (terms: ReadonlyArray<{ kind: string }>): boolean =>
  new Set(terms.map((term) => term.kind)).size === terms.length;

/**
 * The terms of a regional partner's offer that the player reviews. Terms the design has not set
 * are listed in `openDesign`, not invented. Nothing in this schema accepts the offer.
 */
export const regionalPartnerOfferSchema = z
  .object({
    id: brandedIdSchema<"PartnerOfferId">("offer"),
    partnerId: brandedIdSchema<"PartnerId">("partner"),
    title: z.string().min(5),
    summary: z.string().min(20),
    benefits: z.array(regionalPartnerOfferBenefitSchema).min(1),
    restrictions: z.array(regionalPartnerOfferRestrictionSchema).min(1),
    openDesign: z.array(z.string().min(20)).min(1)
  })
  .strict()
  .refine((offer) => hasUniqueKinds(offer.benefits), {
    message: "Each benefit kind may appear only once.",
    path: ["benefits"]
  })
  .refine((offer) => hasUniqueKinds(offer.restrictions), {
    message: "Each restriction kind may appear only once.",
    path: ["restrictions"]
  });

/** A validated regional partner offer. */
export type RegionalPartnerOffer = z.infer<typeof regionalPartnerOfferSchema>;
