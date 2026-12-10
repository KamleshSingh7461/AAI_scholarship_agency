'use client';
import { useEffect, useState } from 'react';
import { isTrackingOptedOut, setTrackingOptOut, trackingDisabled } from '@aci/web-shared/tracking';
import { setMetaPixelOptOut } from '@/components/meta-pixel';

/** Privacy-page switch for the first-party campaign measurement cookies. */
export function TrackingOptOut() {
  const [state, setState] = useState<'loading' | 'on' | 'off' | 'browser'>('loading');

  useEffect(() => {
    if (isTrackingOptedOut()) setState('off');
    else if (trackingDisabled()) setState('browser');
    else setState('on');
  }, []);

  if (state === 'loading') return null;
  if (state === 'browser') {
    return <p><em>Your browser sends a “Do Not Track” or Global Privacy Control signal, so we are not measuring your visits.</em></p>;
  }
  return (
    <p>
      <em>{state === 'on' ? 'Visit measurement is on for this browser.' : 'You have opted out of visit measurement on this browser.'}</em>{' '}
      <button
        type="button"
        className="underline underline-offset-4"
        onClick={() => {
          const optOut = state === 'on';
          setTrackingOptOut(optOut);
          setMetaPixelOptOut(optOut);
          setState(optOut ? 'off' : 'on');
        }}
      >
        {state === 'on' ? 'Opt out' : 'Turn it back on'}
      </button>
    </p>
  );
}
