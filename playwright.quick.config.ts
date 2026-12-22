import { testSelection } from "./tools/e2e-selection.ts";
import { e2eConfig } from "./tools/e2e-config.ts";

export default { ...testSelection(), ...e2eConfig("local") };
