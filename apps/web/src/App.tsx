import { useRoute } from './lib/router';
import { Home } from './screens/Home';
import { Manual } from './screens/Manual';
import { Play } from './screens/Play';
import { Stats } from './screens/Stats';

export function App() {
  const route = useRoute();
  switch (route.name) {
    case 'play':
      return <Play key={route.mode} mode={route.mode} />;
    case 'manual':
      return <Manual />;
    case 'stats':
      return <Stats />;
    default:
      return <Home />;
  }
}
