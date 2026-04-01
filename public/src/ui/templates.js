// src/ui/templates.js

// Import all separated modules
import { reception, cadastro } from './templates/reception.js?v=9';
import { triage } from './templates/triage.js';
import { doctor } from './templates/doctor.js';
import { radiology } from './templates/radiology.js';
import { nursing } from './templates/nursing.js';
import { panel, announcements, config } from './templates/settings.js';
import { monitoring, indicadores } from './templates/indicadores.js';
import { billing } from './templates/billing.js';
import { inpatient } from './templates/inpatient.js';
import { hygiene } from './templates/hygiene.js';
import { reports } from './templates/reports.js';
import { same } from './templates/same.js';
import { pharmacy } from './templates/pharmacy.js';
import { regulation } from './templates/regulation.js';

export const Templates = {
    reception,
    cadastro,
    triage,
    doctor,
    radiology,
    panel,
    announcements,
    monitoring,
    config,
    indicadores,
    nursing,
    billing,
    inpatient,
    hygiene,
    reports,
    same,
    pharmacy,
    regulation
};