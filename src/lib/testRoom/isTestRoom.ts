import { isViewOnly } from "../share/viewOnly";

/** The test room's address: a made-up home with one of everything, kept in memory so that nobody's own rooms are touched. */
export const TEST_ROOM_PATH = "/test-room";
export const isTestRoom = (): boolean => typeof window !== "undefined" && window.location.pathname.replace(/\/$/, "") === TEST_ROOM_PATH;
/** Pages that keep nothing on this device: read-only links and the test room. */
export const savesNothing = (): boolean => isViewOnly() || isTestRoom();
