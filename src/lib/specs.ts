// Display labels for spec keys (same glossary as scripts/04-extract-catalog SPEC_EN).
export const SPEC_LABELS: Record<string, string> = {
  model: "Model", power: "Power", voltage: "Voltage", lightColour: "Light colour / CCT", control: "Control",
  operatingTemp: "Operating temperature", beamAngle: "Beam angle", ledChips: "LED chips", dimensions: "Dimensions",
  moduleSize: "Module size", cutout: "Cut-out", ipRating: "IP rating", material: "Material", notes: "Notes",
  recommendedVoltage: "Recommended operating voltage", powerFactor: "Power factor (typ.)",
  inputVoltageRange: "Input voltage range", inputCurrent: "Input current", efficiency: "Efficiency (typ.)",
  maxInputPower: "Max. input power", defaultCurrent: "Default current", maxCaseTemp: "Max. case temperature",
  thd: "THD (typ.)",
};
export const VARIANT_ORDER = ["power", "dimensions", "moduleSize", "cutout", "beamAngle", "lightColour", "control"];

/** Apple Tech Specs grouping. Keys not listed fall into "Other". */
export const SPEC_GROUPS: { title: string; keys: string[] }[] = [
  { title: "Electrical", keys: ["power", "voltage", "recommendedVoltage", "inputVoltageRange", "inputCurrent", "maxInputPower",
    "defaultCurrent", "powerFactor", "efficiency", "thd"] },
  { title: "Light", keys: ["lightColour", "beamAngle", "ledChips"] },
  { title: "Control", keys: ["control"] },
  { title: "Size and construction", keys: ["dimensions", "moduleSize", "cutout", "material"] },
  { title: "Environment", keys: ["ipRating", "operatingTemp", "maxCaseTemp"] },
  { title: "Notes", keys: ["notes"] },
];
