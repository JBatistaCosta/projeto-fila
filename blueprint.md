# Project Fila Overview
A Firebase-based queue management system for healthcare services.

## Current State
The project has a Firebase structure with `public` and `functions` directories.
It features a modularized architecture (`core`, `modules`, `ui`, `services`).
Core modules include:
- `pharmacyModule.js` (FEFO stock, dispensing, returns)
- `catalogModule.js` (Smart import CMED)
- `prescriptionModule.js` (Contextual Prescribing, Badges)
- Centralized state and Firebase instances in `core/firebaseConfig.js`.

## Recent Changes
- Modularization of `main.js` separating Pharmacy, Catalog, and Prescription logic.
- Implemented FEFO logic and Simple/Strict inventory controls.
- Cache busting fixes for ES6 Modules.

## Upcoming Architecture Additions
### Motor de Validade de Prescrições (Validity Engine)
- Inheritance configuration for Sectors (`validity_hours`, `cutoff_time`, `pre_expiration_alert_minutes`).
- `calculateExpiration` to calculate and store `expires_at` on prescriptions.
- Dashboard for Administration to monitor expired prescriptions.

### Módulo de Enfermagem (Nursing Module `nursingModule.js`)
- **Timeline UI**: Scheduled medications (PUSH from system).
- **SOS / PRN UI**: Pulled by nurse on demand with minimum interval lockouts.
- **Scanner Validations**: QR Code matching for Patient and Medicine Batch.
- **Outcomes**: ADMINISTERED (triggers billing) vs REFUSED (triggers pharmacy return).
- Block actions if prescription is expired (`now > expires_at`).

## Implementation Details
- The project uses Firebase Hosting for the frontend.
- Vanilla JS with ES6 Modules.
- State management via shared `state` object.
