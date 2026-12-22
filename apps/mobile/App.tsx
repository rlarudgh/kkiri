import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback } from 'react';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { KkiriWebView } from './src/kkiri-web-view';

void SplashScreen.preventAutoHideAsync();

export default function App() {
  // Keep the splash until the first page has painted, so no blank white flash.
  const onFirstLoad = useCallback(() => void SplashScreen.hideAsync(), []);
  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <SafeAreaView style={{ flex: 1, backgroundColor: '#ffffff' }} edges={['top', 'bottom']}>
        <KkiriWebView onFirstLoad={onFirstLoad} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
