/** Raw starter airport source records used by the game-data starter fixtures. */
export const rawAirportSourceStub = {
  KALO: {
    icao: "KALO",
    iata: "ALO",
    name: "Waterloo Regional Airport",
    city: "Waterloo",
    state: "IA",
    country: "United States",
    elevationFeet: 873,
    latitude: 42.5571,
    longitude: -92.4003,
    timezone: "America/Chicago"
  },
  KMCW: {
    icao: "KMCW",
    iata: "MCW",
    name: "Mason City Municipal Airport",
    city: "Mason City",
    state: "IA",
    country: "United States",
    elevationFeet: 1214,
    latitude: 43.1578,
    longitude: -93.3313,
    timezone: "America/Chicago"
  }
};

/** Curated starter airport stubs known to the existing game-data package. */
export const curatedAirportStubs = [
  {
    ...rawAirportSourceStub.KALO,
    id: "airport:kalo",
    airportClass: "community" as const,
    startingAirportEligible: true,
    localDemandRating: 42,
    businessDemandRating: 32,
    leisureDemandRating: 28,
    hubPotential: 18,
    gateCapacity: 2,
    slotPressure: 10,
    feeLevel: 18,
    commercialViability: 44,
    runwayClass: "small",
    partnerPresence: 8,
    competitorPresence: 22,
    region: "Midwest",
    marketGroup: "Iowa community airports",
    notes:
      "Sample/stub curated airport: small enough for the founder story with nearby commuter markets.",
    manualOverrides: ["starting-airport-eligible"]
  },
  {
    ...rawAirportSourceStub.KMCW,
    id: "airport:kmcw",
    airportClass: "community" as const,
    startingAirportEligible: true,
    localDemandRating: 34,
    businessDemandRating: 24,
    leisureDemandRating: 30,
    hubPotential: 12,
    gateCapacity: 1,
    slotPressure: 5,
    feeLevel: 16,
    commercialViability: 36,
    runwayClass: "small",
    partnerPresence: 4,
    competitorPresence: 16,
    region: "Midwest",
    marketGroup: "Iowa community airports",
    notes: "Sample/stub curated airport: thin early route target for simple founder operations.",
    manualOverrides: []
  }
];
