"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { responseData } from "@/components/label-shipments/labelShipment.helpers";
import { LabelOrdersAPI } from "@/utils/api";

const POLL_EVERY_MS = 3000;
const POLL_LIMIT = 40;

/** The customer's linked store and how its last order pull went; `revision` reads it again. */
export default function useLabelStore({ enabled, onPulled, revision }) {
  const [store, setStore] = useState(null);
  const [pulling, setPulling] = useState(false);
  const timer = useRef(null);
  const mounted = useRef(true);
  const onPulledRef = useRef(onPulled);
  onPulledRef.current = onPulled;

  useEffect(() => {
    mounted.current = true;
    if (enabled) {
      LabelOrdersAPI.store()
        .then((response) => {
          if (mounted.current) setStore(responseData(response));
        })
        .catch(() => {});
    }
    return () => {
      mounted.current = false;
      clearTimeout(timer.current);
    };
  }, [enabled, revision]);

  /** Resolves when the request is accepted; `onPulled(result)` follows, null when it takes long. */
  const pull = useCallback(async () => {
    setPulling(true);
    let before;
    try {
      before = responseData(await LabelOrdersAPI.sync());
    } catch (error) {
      if (mounted.current) setPulling(false);
      throw error;
    }
    const finish = (result) => {
      setPulling(false);
      onPulledRef.current?.(result);
    };
    const poll = (left) => {
      timer.current = setTimeout(async () => {
        const next = await LabelOrdersAPI.store()
          .then(responseData)
          .catch(() => null);
        if (!mounted.current) return;
        if (next && (next.checked_at !== before.checked_at || next.store?.id !== before.store?.id)) {
          setStore(next);
          finish(next);
        } else if (left > 1) poll(left - 1);
        else finish(null);
      }, POLL_EVERY_MS);
    };
    if (mounted.current) poll(POLL_LIMIT);
  }, []);

  return { store, pulling, pull };
}
