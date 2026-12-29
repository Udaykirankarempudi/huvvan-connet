/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as attendance from "../attendance.js";
import type * as auth from "../auth.js";
import type * as authOrchestrator from "../authOrchestrator.js";
import type * as clerkActions from "../clerkActions.js";
import type * as cms from "../cms.js";
import type * as events from "../events.js";
import type * as googleAuth from "../googleAuth.js";
import type * as googleSheets from "../googleSheets.js";
import type * as http from "../http.js";
import type * as integrity from "../integrity.js";
import type * as lib_adminValidators from "../lib/adminValidators.js";
import type * as lib_authPolicy from "../lib/authPolicy.js";
import type * as lib_eventSchedule from "../lib/eventSchedule.js";
import type * as lib_hostValidators from "../lib/hostValidators.js";
import type * as lib_otpProvider from "../lib/otpProvider.js";
import type * as lib_security from "../lib/security.js";
import type * as lib_sheetsExport from "../lib/sheetsExport.js";
import type * as lib_studentAggregates from "../lib/studentAggregates.js";
import type * as lib_studentValidators from "../lib/studentValidators.js";
import type * as nameAuth from "../nameAuth.js";
import type * as operations from "../operations.js";
import type * as payments from "../payments.js";
import type * as registrations from "../registrations.js";
import type * as scheduleSync from "../scheduleSync.js";
import type * as seed from "../seed.js";
import type * as studentAdmin from "../studentAdmin.js";
import type * as studentAuth from "../studentAuth.js";
import type * as tickets from "../tickets.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  attendance: typeof attendance;
  auth: typeof auth;
  authOrchestrator: typeof authOrchestrator;
  clerkActions: typeof clerkActions;
  cms: typeof cms;
  events: typeof events;
  googleAuth: typeof googleAuth;
  googleSheets: typeof googleSheets;
  http: typeof http;
  integrity: typeof integrity;
  "lib/adminValidators": typeof lib_adminValidators;
  "lib/authPolicy": typeof lib_authPolicy;
  "lib/eventSchedule": typeof lib_eventSchedule;
  "lib/hostValidators": typeof lib_hostValidators;
  "lib/otpProvider": typeof lib_otpProvider;
  "lib/security": typeof lib_security;
  "lib/sheetsExport": typeof lib_sheetsExport;
  "lib/studentAggregates": typeof lib_studentAggregates;
  "lib/studentValidators": typeof lib_studentValidators;
  nameAuth: typeof nameAuth;
  operations: typeof operations;
  payments: typeof payments;
  registrations: typeof registrations;
  scheduleSync: typeof scheduleSync;
  seed: typeof seed;
  studentAdmin: typeof studentAdmin;
  studentAuth: typeof studentAuth;
  tickets: typeof tickets;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
