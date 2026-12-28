import { createContext } from 'react';
import type { Tracker } from './pose.ts';

/** An open camera and the tracker that finds a body in its picture. The picture never leaves the device. */
export type Body = { stream: MediaStream; tracker: Tracker; close: () => void };
/** Opened before the round, in the screening. Without it, Move Along opens the camera itself. */
export const BodyCamera = createContext<Body | null>(null);
