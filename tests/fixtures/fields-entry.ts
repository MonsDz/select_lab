// Bundle entry for the field checks: every element, with Lit, Floating UI and Maskito inlined,
// and the Spanish texts on `window.selectLabEs`. The selects' checks build demo/standalone.ts
// instead; this one stays apart so the fields never depend on the demo.
import '../../src/single/select-lab';
import '../../src/multi/select-lab-multi';
import '../../src/date/select-lab-date';
import * as es from '../../src/locales/es';

(window as any).selectLabEs = es;
