import { describe, expect, it } from "vitest";
import { sampleSaveGame } from "../../game-data/src/index";

import {
  acquisitionOptionSchema,
  acquisitionTypeSchema,
  aircraftInstanceSchema,
  dailyFinancialSummarySchema,
  difficultySchema,
  operationsReportSchema,
  saveGameSchema,
  objectiveRequirementSchema,
  productName,
  ownershipControlSchema,
  regionalPartnerOfferSchema,
  simulationPaceSchema
} from "./index";

describe("shared package", () => {
  it("exports the product name", () => {
    expect(productName).toBe("Airline Career Simulator");
  });

  it("normalizes the legacy relaxed difficulty to easy and keeps other presets", () => {
    expect(difficultySchema.parse("relaxed")).toBe("easy");
    expect(difficultySchema.parse("hard")).toBe("hard");
  });

  it("validates fixed simulation pace settings", () => {
    expect(
      simulationPaceSchema.parse({
        id: "standard",
        displayName: "Standard",
        realMinutesPerGameDay: 60,
        catchUpEnabled: true,
        catchUpCapGameDays: 7
      })
    ).toMatchObject({
      id: "standard",
      catchUpEnabled: true
    });
  });

  it("rejects save data whose current game time predates airline founding", () => {
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2020-01-01T00:00:00.000Z"
      }).success
    ).toBe(false);
  });

  it("accepts ISO timestamps with Z or numeric timezone offsets and rejects offset-free strings", () => {
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2026-06-01T12:00:00.000Z"
      }).success
    ).toBe(true);
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2026-06-01T12:00:00+02:00"
      }).success
    ).toBe(true);
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2026-06-01T12:00:00-05:00"
      }).success
    ).toBe(true);
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "2026-06-01T12:00:00"
      }).success
    ).toBe(false);
    expect(
      saveGameSchema.safeParse({
        ...sampleSaveGame,
        currentGameTime: "not-a-timestamp"
      }).success
    ).toBe(false);
  });

  it("validates ISO calendar dates on daily financial summaries", () => {
    const baseSummary = {
      revenue: 5000,
      expenses: 3200,
      profitLoss: 1800,
      transactions: []
    };

    expect(
      dailyFinancialSummarySchema.safeParse({
        ...baseSummary,
        date: "2026-05-11"
      }).success
    ).toBe(true);
    expect(
      dailyFinancialSummarySchema.safeParse({
        ...baseSummary,
        date: "2026-02-30"
      }).success
    ).toBe(false);
    expect(
      dailyFinancialSummarySchema.safeParse({
        ...baseSummary,
        date: "2026-13-01"
      }).success
    ).toBe(false);
    expect(
      dailyFinancialSummarySchema.safeParse({
        ...baseSummary,
        date: "05/11/2026"
      }).success
    ).toBe(false);
    expect(
      dailyFinancialSummarySchema.safeParse({
        ...baseSummary,
        date: "2026-05-11T08:00:00Z"
      }).success
    ).toBe(false);
  });

  it("validates aircraft ownership and partner control metadata", () => {
    const aircraft = aircraftInstanceSchema.parse({
      id: "aircraft:partner-bridge-1",
      aircraftTypeId: "aircraft-type:hawthorne-hj72-bridge",
      registration: "NC-772PB",
      ageYears: 2,
      flightHours: 1200,
      cycles: 820,
      condition: 92,
      cabinCondition: 88,
      reliabilityModifier: 4,
      maintenanceStatus: "available",
      ownership: {
        acquisitionType: "partner-financed",
        legalOwner: "player-airline",
        paymentResponsibleParty: "shared",
        operationalControl: "shared",
        partnerId: "partner:northstar",
        partnerContractId: "contract:northstar-feed",
        restrictedToContractIds: ["contract:northstar-feed"],
        canBeRetainedAfterSeparation: true,
        buyoutPrice: 1800000,
        mustReturnOnSeparation: false
      },
      monthlyPayment: 42000,
      residualValue: 2400000,
      assignedBase: "airport:kalo",
      contractRestrictions: ["contract:northstar-feed"]
    });

    expect(aircraft.ownership.acquisitionType).toBe("partner-financed");
    expect(aircraft.ownership.canBeRetainedAfterSeparation).toBe(true);
  });

  it("accepts a valid acquisition option for every supported structure", () => {
    expect(acquisitionTypeSchema.options).toEqual([
      "starting-aircraft",
      "new-purchase",
      "used-purchase",
      "operating-lease",
      "wet-lease",
      "finance-lease",
      "partner-owned",
      "partner-financed"
    ]);

    const baseOption = {
      acquisitionType: "new-purchase",
      upfrontCost: 400000,
      monthlyPayment: 0,
      deliveryTimeDays: 0,
      legalOwner: "player-airline",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    };
    const validOptions = [
      { acquisitionType: "starting-aircraft", upfrontCost: 232000 },
      { acquisitionType: "new-purchase" },
      { acquisitionType: "used-purchase", upfrontCost: 250000 },
      {
        acquisitionType: "operating-lease",
        upfrontCost: 17000,
        monthlyPayment: 8500,
        legalOwner: "lessor",
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      },
      {
        acquisitionType: "wet-lease",
        upfrontCost: 20000,
        monthlyPayment: 15000,
        legalOwner: "lessor",
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      },
      {
        acquisitionType: "finance-lease",
        upfrontCost: 30000,
        monthlyPayment: 12000
      },
      {
        acquisitionType: "partner-owned",
        upfrontCost: 0,
        monthlyPayment: 0,
        legalOwner: "partner-airline",
        paymentResponsibleParty: "partner-airline",
        operationalControl: "shared",
        partnerId: "partner:northstar",
        partnerContractId: "contract:northstar-feed",
        restrictedToContractIds: ["contract:northstar-feed"],
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      },
      {
        acquisitionType: "partner-financed",
        upfrontCost: 250000,
        monthlyPayment: 165000,
        paymentResponsibleParty: "shared",
        operationalControl: "shared",
        partnerId: "partner:northstar",
        partnerContractId: "contract:northstar-feed",
        restrictedToContractIds: ["contract:northstar-feed"],
        buyoutPrice: 3600000
      }
    ].map((override) => ({ ...baseOption, ...override }));

    for (const option of validOptions) {
      expect(acquisitionOptionSchema.safeParse(option).success).toBe(true);
    }
  });

  it("rejects inconsistent purchase and starting-aircraft acquisition options", () => {
    const purchaseBase = {
      acquisitionType: "new-purchase",
      upfrontCost: 400000,
      monthlyPayment: 0,
      deliveryTimeDays: 0,
      legalOwner: "player-airline",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    };

    for (const acquisitionType of ["starting-aircraft", "new-purchase", "used-purchase"] as const) {
      const base = { ...purchaseBase, acquisitionType };
      expect(acquisitionOptionSchema.safeParse(base).success).toBe(true);

      const zeroUpfront = acquisitionOptionSchema.safeParse({ ...base, upfrontCost: 0 });
      expect(zeroUpfront.success).toBe(false);
      if (!zeroUpfront.success) {
        expect(zeroUpfront.error.issues).toContainEqual(
          expect.objectContaining({
            path: ["upfrontCost"],
            message: `${acquisitionType} requires a positive upfrontCost.`
          })
        );
      }

      expect(acquisitionOptionSchema.safeParse({ ...base, monthlyPayment: 500 }).success).toBe(
        false
      );
      expect(acquisitionOptionSchema.safeParse({ ...base, legalOwner: "lessor" }).success).toBe(
        false
      );
      expect(
        acquisitionOptionSchema.safeParse({ ...base, paymentResponsibleParty: "shared" }).success
      ).toBe(false);
      expect(
        acquisitionOptionSchema.safeParse({ ...base, canBeRetainedAfterSeparation: false }).success
      ).toBe(false);
      expect(
        acquisitionOptionSchema.safeParse({ ...base, mustReturnOnSeparation: true }).success
      ).toBe(false);
    }
  });

  it("rejects lease acquisition options with contradictory costs or ownership", () => {
    const leaseBase = {
      acquisitionType: "operating-lease",
      upfrontCost: 17000,
      monthlyPayment: 8500,
      deliveryTimeDays: 0,
      legalOwner: "lessor",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      canBeRetainedAfterSeparation: false,
      mustReturnOnSeparation: true
    };

    for (const acquisitionType of ["operating-lease", "wet-lease", "finance-lease"] as const) {
      const expectedOwner = acquisitionType === "finance-lease" ? "player-airline" : "lessor";
      const base = {
        ...leaseBase,
        acquisitionType,
        legalOwner: expectedOwner,
        canBeRetainedAfterSeparation: acquisitionType === "finance-lease",
        mustReturnOnSeparation: acquisitionType !== "finance-lease"
      };
      expect(acquisitionOptionSchema.safeParse(base).success).toBe(true);

      const noMonthlyPayment = acquisitionOptionSchema.safeParse({
        ...base,
        monthlyPayment: 0
      });
      expect(noMonthlyPayment.success).toBe(false);
      if (!noMonthlyPayment.success) {
        expect(noMonthlyPayment.error.issues).toContainEqual(
          expect.objectContaining({
            path: ["monthlyPayment"],
            message: `${acquisitionType} requires a positive monthlyPayment.`
          })
        );
      }

      expect(
        acquisitionOptionSchema.safeParse({
          ...base,
          legalOwner: expectedOwner === "lessor" ? "player-airline" : "lessor"
        }).success
      ).toBe(false);
      expect(
        acquisitionOptionSchema.safeParse({ ...base, paymentResponsibleParty: "partner-airline" })
          .success
      ).toBe(false);
      expect(
        acquisitionOptionSchema.safeParse({
          ...base,
          canBeRetainedAfterSeparation: !base.canBeRetainedAfterSeparation
        }).success
      ).toBe(false);
      expect(
        acquisitionOptionSchema.safeParse({
          ...base,
          mustReturnOnSeparation: !base.mustReturnOnSeparation
        }).success
      ).toBe(false);
    }
  });

  it("requires a partner identity and consistent roles for partner acquisitions", () => {
    const partnerBase = {
      acquisitionType: "partner-owned",
      upfrontCost: 0,
      monthlyPayment: 0,
      deliveryTimeDays: 0,
      legalOwner: "partner-airline",
      paymentResponsibleParty: "partner-airline",
      operationalControl: "shared",
      canBeRetainedAfterSeparation: false,
      mustReturnOnSeparation: true
    };

    for (const acquisitionType of ["partner-owned", "partner-financed"] as const) {
      expect(acquisitionOptionSchema.safeParse({ ...partnerBase, acquisitionType }).success).toBe(
        false
      );
    }

    const validPartnerOwned = {
      ...partnerBase,
      partnerId: "partner:northstar"
    };
    expect(
      acquisitionOptionSchema.safeParse({
        ...validPartnerOwned,
        paymentResponsibleParty: "player-airline"
      }).success
    ).toBe(false);
    expect(
      acquisitionOptionSchema.safeParse({ ...validPartnerOwned, legalOwner: "player-airline" })
        .success
    ).toBe(false);
    expect(acquisitionOptionSchema.safeParse(validPartnerOwned).success).toBe(true);

    const partnerFinanced = acquisitionOptionSchema.safeParse({
      ...partnerBase,
      acquisitionType: "partner-financed",
      monthlyPayment: 165000,
      paymentResponsibleParty: "none",
      partnerId: "partner:northstar",
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    });
    expect(partnerFinanced.success).toBe(false);
    if (!partnerFinanced.success) {
      expect(partnerFinanced.error.issues).toContainEqual(
        expect.objectContaining({
          path: ["paymentResponsibleParty"],
          message: "Monthly payments require a responsible party."
        })
      );
    }

    expect(
      acquisitionOptionSchema.safeParse({
        ...partnerBase,
        partnerId: "partner:northstar",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: true
      }).success
    ).toBe(false);
  });

  it("requires a partner identity for partner-owned and partner-financed acquisitions", () => {
    for (const acquisitionType of ["partner-owned", "partner-financed"] as const) {
      expect(
        acquisitionOptionSchema.safeParse({
          acquisitionType,
          upfrontCost: 0,
          monthlyPayment: 0,
          deliveryTimeDays: 0,
          legalOwner: "partner-airline",
          paymentResponsibleParty: "partner-airline",
          operationalControl: "partner-airline",
          canBeRetainedAfterSeparation: false,
          mustReturnOnSeparation: true
        }).success
      ).toBe(false);
    }

    expect(
      ownershipControlSchema.safeParse({
        acquisitionType: "partner-owned",
        legalOwner: "partner-airline",
        paymentResponsibleParty: "partner-airline",
        operationalControl: "partner-airline",
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      }).success
    ).toBe(false);

    expect(
      acquisitionOptionSchema.safeParse({
        acquisitionType: "new-purchase",
        upfrontCost: 420000,
        monthlyPayment: 0,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      }).success
    ).toBe(true);
  });

  it("enforces ownership consistency on aircraft ownership metadata", () => {
    const ownershipBase = {
      acquisitionType: "starting-aircraft",
      legalOwner: "player-airline",
      paymentResponsibleParty: "player-airline",
      operationalControl: "player-airline",
      canBeRetainedAfterSeparation: true,
      mustReturnOnSeparation: false
    };

    expect(ownershipControlSchema.safeParse(ownershipBase).success).toBe(true);
    expect(
      ownershipControlSchema.safeParse({ ...ownershipBase, legalOwner: "lessor" }).success
    ).toBe(false);
    expect(
      ownershipControlSchema.safeParse({
        ...ownershipBase,
        paymentResponsibleParty: "partner-airline"
      }).success
    ).toBe(false);
    expect(
      ownershipControlSchema.safeParse({
        ...ownershipBase,
        mustReturnOnSeparation: true
      }).success
    ).toBe(false);
    expect(
      ownershipControlSchema.safeParse({
        ...ownershipBase,
        acquisitionType: "operating-lease"
      }).success
    ).toBe(false);
    expect(
      ownershipControlSchema.safeParse({
        acquisitionType: "partner-owned",
        legalOwner: "partner-airline",
        paymentResponsibleParty: "partner-airline",
        operationalControl: "partner-airline",
        partnerId: "partner:northstar",
        canBeRetainedAfterSeparation: false,
        mustReturnOnSeparation: true
      }).success
    ).toBe(true);
  });

  it("accepts optional objective reliability threshold percentages", () => {
    const base = {
      id: "operate-reliable-scheduled-service",
      type: "maintain-reliability",
      targetValue: 5,
      description: "Operate five scheduled days at or above the reliability target."
    };

    expect(objectiveRequirementSchema.parse({ ...base, thresholdPercent: 85 })).toMatchObject({
      thresholdPercent: 85
    });
    expect(objectiveRequirementSchema.parse(base)).not.toHaveProperty("thresholdPercent");
    expect(objectiveRequirementSchema.safeParse({ ...base, thresholdPercent: 100 }).success).toBe(
      true
    );
    expect(objectiveRequirementSchema.safeParse({ ...base, thresholdPercent: 101 }).success).toBe(
      false
    );
    expect(objectiveRequirementSchema.safeParse({ ...base, thresholdPercent: -1 }).success).toBe(
      false
    );
    expect(objectiveRequirementSchema.safeParse({ ...base, thresholdPercent: 85.5 }).success).toBe(
      false
    );
  });

  it("enforces constraints on acquisition option fields", () => {
    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: -1,
        monthlyPayment: 0,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();

    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: 420000,
        monthlyPayment: -500,
        deliveryTimeDays: 0,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();

    expect(() =>
      acquisitionOptionSchema.parse({
        acquisitionType: "new-purchase",
        upfrontCost: 420000,
        monthlyPayment: 0,
        deliveryTimeDays: -1,
        legalOwner: "player-airline",
        paymentResponsibleParty: "player-airline",
        operationalControl: "player-airline",
        canBeRetainedAfterSeparation: true,
        mustReturnOnSeparation: false
      })
    ).toThrow();
  });

  it("allows fractional aircraft and report condition scores while keeping 0-100 bounds", () => {
    const baseAircraft = sampleSaveGame.aircraft[0];
    if (!baseAircraft) throw new Error("Sample save aircraft is missing.");
    const fractionalAircraft = {
      ...baseAircraft,
      condition: 77.89,
      cabinCondition: 61.5
    };
    expect(aircraftInstanceSchema.safeParse(fractionalAircraft).success).toBe(true);
    expect(
      aircraftInstanceSchema.safeParse({ ...fractionalAircraft, condition: 100.01 }).success
    ).toBe(false);
    expect(
      aircraftInstanceSchema.safeParse({ ...fractionalAircraft, condition: -0.01 }).success
    ).toBe(false);
    expect(
      aircraftInstanceSchema.safeParse({ ...fractionalAircraft, cabinCondition: 100.01 }).success
    ).toBe(false);

    const baseReport = {
      id: "report:condition-wear-test",
      reportType: "daily-summary",
      createdAt: "2026-05-04T08:00:00.000Z",
      simulatedTimeRange: {
        startsAt: "2026-05-04T00:00:00.000Z",
        endsAt: "2026-05-05T00:00:00.000Z"
      },
      flightsOperated: 2,
      passengersCarried: 8,
      revenue: 600,
      costs: 250,
      profitLoss: 350,
      reliability: 100,
      aircraftConditionChanges: [
        {
          aircraftId: baseAircraft.id,
          conditionBefore: 78,
          conditionAfter: 77.89
        },
        {
          aircraftId: baseAircraft.id,
          conditionBefore: 77.89,
          conditionAfter: 77.78
        }
      ],
      contractProgress: [],
      objectiveProgress: [],
      warnings: []
    };
    expect(operationsReportSchema.safeParse(baseReport).success).toBe(true);
    expect(
      operationsReportSchema.safeParse({
        ...baseReport,
        aircraftConditionChanges: [
          {
            aircraftId: baseAircraft.id,
            conditionBefore: -0.01,
            conditionAfter: 77.89
          }
        ]
      }).success
    ).toBe(false);
    expect(
      operationsReportSchema.safeParse({
        ...baseReport,
        aircraftConditionChanges: [
          {
            aircraftId: baseAircraft.id,
            conditionBefore: 78,
            conditionAfter: 100.01
          }
        ]
      }).success
    ).toBe(false);
  });
});

describe("regional partner offer schema", () => {
  /**
   * Builds one benefit line for a test offer.
   *
   * @param kind - Benefit kind to set.
   * @returns A benefit line with valid wording.
   */
  const benefit = (kind: string) => ({
    kind,
    label: "Partner funding",
    detail: "The amounts and terms are not set yet, so the offer names no figure."
  });

  /**
   * Builds one restriction line for a test offer.
   *
   * @param kind - Restriction kind to set.
   * @returns A restriction line with valid wording.
   */
  const restriction = (kind: string) => ({
    kind,
    label: "Less route freedom",
    detail: "Partner flying limits which routes the airline can open on its own."
  });

  const validOffer = {
    id: "offer:prairie-crest-first",
    partnerId: "partner:prairie-crest",
    title: "Prairie Crest partnership offer",
    summary: "The partner helps the airline grow, and the help comes with strings attached.",
    benefits: [benefit("funding"), benefit("routes")],
    restrictions: [restriction("route-freedom")],
    openDesign: ["Funding amounts and payment timing are not set in the design docs yet."]
  };

  it("accepts a well-formed offer with distinct benefit and restriction kinds", () => {
    expect(regionalPartnerOfferSchema.safeParse(validOffer).success).toBe(true);
  });

  it("rejects an offer that lists the same benefit or restriction kind twice", () => {
    const repeatedBenefit = regionalPartnerOfferSchema.safeParse({
      ...validOffer,
      benefits: [benefit("funding"), benefit("funding")]
    });
    const repeatedRestriction = regionalPartnerOfferSchema.safeParse({
      ...validOffer,
      restrictions: [restriction("route-freedom"), restriction("route-freedom")]
    });

    expect(repeatedBenefit.success).toBe(false);
    expect(repeatedRestriction.success).toBe(false);
  });

  it("rejects unknown kinds, sections with no lines, and an offer with no open design notes", () => {
    expect(
      regionalPartnerOfferSchema.safeParse({ ...validOffer, benefits: [benefit("free-money")] })
        .success
    ).toBe(false);
    expect(regionalPartnerOfferSchema.safeParse({ ...validOffer, restrictions: [] }).success).toBe(
      false
    );
    expect(regionalPartnerOfferSchema.safeParse({ ...validOffer, openDesign: [] }).success).toBe(
      false
    );
  });

  it("rejects acceptance fields, so offer data cannot accept the offer on its own", () => {
    expect(regionalPartnerOfferSchema.safeParse({ ...validOffer, accepted: true }).success).toBe(
      false
    );
  });

  it("rejects an ID that is not a partner ID, and wording too short to explain a term", () => {
    expect(
      regionalPartnerOfferSchema.safeParse({ ...validOffer, partnerId: "airline:prairie-crest" })
        .success
    ).toBe(false);
    expect(
      regionalPartnerOfferSchema.safeParse({
        ...validOffer,
        benefits: [{ ...benefit("funding"), detail: "Short." }]
      }).success
    ).toBe(false);
  });
});
