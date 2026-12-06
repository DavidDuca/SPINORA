import type { ComponentType, LazyExoticComponent } from 'react';
import type { GameInfo } from '../../types';
import { lazy } from 'react';
const Slots = lazy(() => import('./Slots'));
const SuperAce = lazy(() => import('./SuperAce'));
const ColorGame = lazy(() => import('./ColorGame'));

export const PLAY_SCREENS: Record<string, ComponentType<{ game: GameInfo }> | LazyExoticComponent<ComponentType<{ game: GameInfo }>>> = { 'scatter-slots': Slots, 'super-ace': SuperAce, 'color-game': ColorGame };
