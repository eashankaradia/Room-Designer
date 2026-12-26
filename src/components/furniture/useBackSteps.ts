import * as React from "react";

/**
 * Lets the phone's Back button (or the browser's) step back through something
 * drawn over the page, instead of leaving the app. `depth` is how many steps in
 * it is, 0 when closed; `onBack` goes one step back.
 */
export function useBackSteps(depth: number, onBack: () => void) {
  const pushed = React.useRef(0);
  /** Steps taken off by the page itself, whose "popstate" isn't a tap on Back. */
  const own = React.useRef(0);
  const back = React.useRef(onBack);
  React.useEffect(() => void (back.current = onBack));

  React.useEffect(() => {
    const onPop = () => {
      if (own.current > 0) return void (own.current -= 1);
      if (pushed.current === 0) return;
      pushed.current -= 1;
      back.current();
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  React.useEffect(() => {
    const by = depth - pushed.current;
    pushed.current = depth;
    if (by > 0) for (let i = 0; i < by; i++) window.history.pushState(null, "");
    else if (by < 0) {
      own.current += 1;
      window.history.go(by);
    }
  }, [depth]);
}
