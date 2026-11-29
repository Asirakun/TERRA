import { buildConfiguration } from '../src/lib/build-config';
import { loadEnvConfig } from '@next/env';
try {
  loadEnvConfig(process.cwd(), false);
  const configuration = buildConfiguration(process.env);
  console.log(`Build configuration valid. Cloud ${configuration.cloudConfigured ? 'enabled' : 'disabled (guest demo)'}. Site origin: ${configuration.siteUrl}`);
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Invalid build configuration.');
  process.exitCode = 1;
}
