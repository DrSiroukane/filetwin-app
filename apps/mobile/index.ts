import { registerRootComponent } from 'expo';

import App from './App';
import { applyAppearance, savedAppearance } from './src/appearance';
import { startLanguage } from './src/language';

// Before the first screen, so that it is drawn in the right mode and language (BR-UI-01, BR-UI-05).
applyAppearance(savedAppearance());
startLanguage();

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
