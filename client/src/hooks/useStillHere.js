import { useEffect, useRef } from 'react';

/** For the end of a slow request: `.current` is false once the person has moved on to another page. */
export function useStillHere() {
  const here = useRef(true);
  useEffect(() => {
    here.current = true;
    return () => { here.current = false; };
  }, []);
  return here;
}
