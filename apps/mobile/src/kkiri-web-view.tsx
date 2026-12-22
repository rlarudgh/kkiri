import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import type { WebViewSource } from 'react-native-webview/lib/WebViewTypes';
import { config } from './config';
import { nativeGithubLogin } from './login';
import { classify } from './routing';

const START = { uri: `${config.web}/app` };

/**
 * The library types `WebView<P = undefined>` props as `WebViewProps & P`, which collapses to
 * `never` under current TypeScript; an explicit empty `P` restores the real props.
 */
type NoExtraProps = Record<never, never>;

/** The whole app: kkiri web in a webview, with GitHub login and outside links handled natively. */
export function KkiriWebView({ onFirstLoad }: { onFirstLoad: () => void }) {
  const ref = useRef<WebView<NoExtraProps>>(null);
  const canGoBack = useRef(false);
  const [source, setSource] = useState<WebViewSource>(START);
  const [failed, setFailed] = useState(false);

  // Android back button walks the webview history before leaving the app.
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (!canGoBack.current) return false;
      ref.current?.goBack();
      return true;
    });
    return () => sub.remove();
  }, []);

  const login = useCallback(async (next: string) => {
    const result = await nativeGithubLogin();
    if (result.kind === 'cancel') return; // stay on the login page
    if (result.kind === 'error') {
      setSource({
        uri: `${config.web}/login?error=${encodeURIComponent(result.error)}&next=${encodeURIComponent(next)}`,
      });
      return;
    }
    // Hand the session to the webview's cookie jar; the token travels in a header, not the URL.
    setSource({
      uri: `${config.api}/auth/web-session?next=${encodeURIComponent(next)}`,
      method: 'POST',
      headers: { authorization: `Bearer ${result.token}` },
    });
  }, []);

  const onShouldStart = useCallback(
    (req: { url: string }) => {
      const nav = classify(req.url, config);
      if (nav.kind === 'web') return true;
      if (nav.kind === 'github-login') void login(nav.next);
      else if (/^https?:/i.test(req.url)) void WebBrowser.openBrowserAsync(req.url);
      else void Linking.openURL(req.url).catch(() => undefined);
      return false;
    },
    [login],
  );

  if (failed) {
    return (
      <View style={styles.center}>
        <Text style={styles.title}>연결할 수 없어요</Text>
        <Text style={styles.body}>인터넷 연결을 확인한 뒤 다시 시도해 주세요.</Text>
        <Pressable
          accessibilityRole="button"
          style={styles.button}
          onPress={() => {
            setFailed(false);
            ref.current?.reload();
          }}
        >
          <Text style={styles.buttonText}>다시 시도</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <WebView<NoExtraProps>
      ref={ref}
      source={source}
      style={styles.web}
      applicationNameForUserAgent="kkiri-app/0.1.0"
      sharedCookiesEnabled
      thirdPartyCookiesEnabled
      pullToRefreshEnabled
      allowsBackForwardNavigationGestures
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={onShouldStart}
      onNavigationStateChange={(s: WebViewNavigation) => {
        canGoBack.current = s.canGoBack;
      }}
      onLoadEnd={onFirstLoad}
      onError={() => setFailed(true)}
      onHttpError={(e) => {
        if (e.nativeEvent.statusCode >= 500) setFailed(true);
      }}
    />
  );
}

const styles = StyleSheet.create({
  web: { flex: 1, backgroundColor: '#ffffff' },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: 24,
    backgroundColor: '#ffffff',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#111827' },
  body: { fontSize: 14, color: '#6b7280', textAlign: 'center' },
  button: {
    marginTop: 12,
    height: 44,
    paddingHorizontal: 20,
    borderRadius: 8,
    justifyContent: 'center',
    backgroundColor: '#2b52f2',
  },
  buttonText: { fontSize: 15, fontWeight: '600', color: '#ffffff' },
});
