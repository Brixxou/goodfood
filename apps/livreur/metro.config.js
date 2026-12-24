const { getDefaultConfig } = require('expo/metro-config');
const { resolve } = require('node:path');

const config = getDefaultConfig(__dirname);
// Les couleurs sont partagées avec le site, dans apps/theme.
config.watchFolders = [...config.watchFolders, resolve(__dirname, '../theme')];
module.exports = config;
