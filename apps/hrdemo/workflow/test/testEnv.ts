// npm test is the test environment (its services, its connectors' test answers): APP_ENV=test unless the command line says
// otherwise. Imported first by features.ts, before bpmn-web loads .env: a .env's APP_ENV=development does not make the
// tests call the real services (dotenv keeps a value already set).
process.env.APP_ENV ??= 'test';
