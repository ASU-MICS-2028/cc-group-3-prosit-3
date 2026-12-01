---
issue: 24
title: The citizen app is a PWA in React + TypeScript + Vite
date: 2026-12-01
decided_by: Perfect
status: proposed
---

## Context

The citizen app (#24) needed a stack before any code. Residents use a wide range of phones, many low-end, and the team has under two weeks to the final submission. Elise's dashboard (#23) already uses React + TypeScript + Vite, and both apps share the CSS design system (#17).

## Options

1. **PWA in React + TypeScript + Vite.** Same stack as the dashboard, so teammates can review each other's code and reuse the design CSS as-is. It runs in any phone browser, installs to the home screen without an app store, and can start offline with a service worker. Against: no app-store presence, and push notifications on iPhones are limited.
2. **PWA in plain HTML and JavaScript.** No build step. Against: it doesn't match the dashboard's code, and gets harder to keep tidy as reporting (#34) and alert questions (#41) are added.
3. **Native app (Expo / React Native).** App-store presence and full push notifications. Against: needs a phone or emulator and extra tooling, can't use the CSS design system directly, and app-store review doesn't fit the timeline.

## Decision

Option 1: a PWA in React + TypeScript + Vite, using the same major versions as `web/`.

## Consequences

- One stack for both front ends; the design system's CSS files are imported directly.
- The build is static files, so hosting is the same as the dashboard's (S3 + CloudFront or similar; Eugene's call).
- If the AMA later needs strong push notifications on iPhones, a native wrapper would be a new decision.
