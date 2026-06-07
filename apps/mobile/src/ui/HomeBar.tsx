import { useRouter, useSegments } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';

// persistent footer with a quick-jump to the main menu, hidden on the home route itself (would be redundant)
// pushes (not replaces) so the back button still returns to the previous screen
export function HomeBar() {
  const router = useRouter();
  const segments = useSegments();
  // segments for the (app) home route is ['(app)'], anything deeper has more entries so show the bar there
  const isHome = segments.length <= 1 || (segments.length === 1 && segments[0] === '(app)');
  // onboarding is a guided flow with its own Skip/Continue buttons, a Home shortcut there would bypass it (and strand the justRegistered flag)
  const inOnboarding = (segments as string[]).some(
    (s) => s === 'onboarding' || s === 'onboarding-diet',
  );
  if (isHome || inOnboarding) return null;
  return (
    <View style={styles.bar}>
      <Pressable
        onPress={() => router.push('/(app)')}
        style={({ pressed }) => [styles.btn, pressed && styles.btnPressed]}
      >
        <Text style={styles.text}>⌂ Home</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    justifyContent: 'center',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
    backgroundColor: '#fff',
  },
  btn: {
    paddingHorizontal: 28,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: '#edf2f7',
  },
  btnPressed: { backgroundColor: '#cbd5e0' },
  text: { fontSize: 14, fontWeight: '600', color: '#1a202c' },
});
