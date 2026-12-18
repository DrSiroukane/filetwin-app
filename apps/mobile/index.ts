import { registerRootComponent } from 'expo';

import App from './App';
import { applyAppearance, savedAppearance } from './src/appearance';

// Before the first screen, so that it is drawn in the right mode (BR-UI-01).
applyAppearance(savedAppearance());

// registerRootComponent calls AppRegistry.registerComponent('main', () => App);
// It also ensures that whether you load the app in Expo Go or in a native build,
// the environment is set up appropriately
registerRootComponent(App);
