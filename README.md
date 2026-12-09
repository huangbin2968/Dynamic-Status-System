# DSS — Dynamic Status System

A mobile-first, frontend-only status HUD extension for TauriTavern and SillyTavern-compatible hosts.

## Compatibility target

- TauriTavern 2.5.1
- SillyTavern frontend compatibility baseline 1.19.1
- Android-first UI design

## Installation

In TauriTavern, open **Extensions → Install Extension**, paste:

`https://github.com/huangbin2968/Dynamic-Status-System`

Install the default branch, enable the extension, then reopen the Extensions panel.

## Version 0.1.0

This is an installation and storage smoke-test build. It verifies that the extension loads and that TauriTavern's per-chat JSON store can be read and written. It does not yet parse hidden state tags or automatically update character state.

## Planned features

- Hidden DSS protocol blocks, parsed outside visible roleplay text
- Independent state per character and chat
- ADD / UPDATE / KEEP / REMOVE operations with validation
- Collapsible multi-character status cards
- Rollback and swipe-aware history reconciliation

## Safety

AI-provided values must be rendered as text, never injected as HTML. State operations will be validated before persistence. The extension does not require a Node.js server plugin.
