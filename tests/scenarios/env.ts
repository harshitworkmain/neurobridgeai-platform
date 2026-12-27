/** Settings for the older demo. Imported first, because its code reads them as soon as it loads. */
Object.assign(process.env, { DEMO_DATABASE: ':memory:', CLINICIAN_ACCESS_CODE: 'open sesame', JWT_SECRET: 'made up for the scenarios' });
