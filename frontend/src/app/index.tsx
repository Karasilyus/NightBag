import WelcomeScreen from '../screens/WelcomeScreen';
import ExpoScreen from '../navigation/ExpoScreen';

export default function IndexRoute() {
  return <ExpoScreen screen={WelcomeScreen} />;
}
