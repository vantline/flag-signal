import { useEffect, useState } from 'react';
import { MODES, type ModeId } from '@flag-signal/domain';

/** 画面の切り替え。静的配信とオフラインで確実に動くよう、ハッシュで持つ */
export type Route =
  | { name: 'home' }
  | { name: 'play'; mode: ModeId }
  | { name: 'manual' }
  | { name: 'chart' }
  | { name: 'about' }
  | { name: 'stats' };

export function parseHash(hash: string): Route {
  const path = hash.replace(/^#\/?/, '');
  const [head, arg] = path.split('/');
  if (head === 'play' && MODES.some((m) => m.id === arg)) return { name: 'play', mode: arg as ModeId };
  if (head === 'manual') return { name: 'manual' };
  if (head === 'chart') return { name: 'chart' };
  if (head === 'about') return { name: 'about' };
  if (head === 'stats') return { name: 'stats' };
  return { name: 'home' };
}

export function routeHref(route: Route): string {
  switch (route.name) {
    case 'home':
      return '#/';
    case 'play':
      return `#/play/${route.mode}`;
    default:
      return `#/${route.name}`;
  }
}

export function navigate(route: Route) {
  window.location.hash = routeHref(route);
}

export function useRoute(): Route {
  const [route, setRoute] = useState(() => parseHash(window.location.hash));
  useEffect(() => {
    const on = () => {
      setRoute(parseHash(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return route;
}
