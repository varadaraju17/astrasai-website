export type { ServiceData, SubServiceData } from "./services/types";
export { individualServices } from "./services/individual";

import { webAndAppServices } from "./services/webAndApps";
import { softwareServices } from "./services/software";
import { growthAiServices } from "./services/growthAi";
import { growthStrategyServices } from "./services/growthStrategy";
import type { ServiceData } from "./services/types";

export const businessServices: ServiceData[] = [
  ...webAndAppServices,
  ...softwareServices,
  ...growthAiServices,
  ...growthStrategyServices,
];
