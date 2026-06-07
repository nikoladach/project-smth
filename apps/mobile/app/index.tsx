import { ActivityIndicator, StyleSheet, View } from 'react-native';

// splash while the auth gate in _layout decides where to send us
export default function Index() {
  return (
    <View style={styles.container}>
      <ActivityIndicator />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: '#fff' },
});
