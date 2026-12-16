import { useCallback, useEffect, useState } from 'react';
import { fetchActiveRide } from '../services/api/ridesApi';

// The result screens end with a "return" button. Going to the Active Ride screen would START a ride
// if none is running, so only offer that when a ride really is in progress; otherwise go Home.
export default function useReturnTarget(navigation) {
  const [rideActive, setRideActive] = useState(false);

  useEffect(() => {
    let active = true;
    fetchActiveRide()
      .then((ride) => active && setRideActive(!!ride))
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const goBack = useCallback(() => {
    if (rideActive) navigation.navigate('ActiveRide');
    else navigation.reset({ index: 0, routes: [{ name: 'Main' }] });
  }, [rideActive, navigation]);

  return {
    returnLabel: rideActive ? 'RETURN TO ACTIVE RIDE' : 'BACK TO HOME',
    returnIcon: rideActive ? 'two-wheeler' : 'home',
    goBack,
  };
}
