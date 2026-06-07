// Monorepo-aware Metro config for the Dietary Companion mobile app.
const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '../..');

const config = getDefaultConfig(projectRoot);

config.watchFolders = [workspaceRoot];

config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

config.resolver.unstable_enableSymlinks = true;

// Explicit alias for the workspace package (pnpm doesn't always link it
// under hoisted mode on Windows).
config.resolver.extraNodeModules = {
  '@app/shared': path.resolve(workspaceRoot, 'packages/shared'),
};

module.exports = config;
