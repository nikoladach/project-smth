import { Stack } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { HomeBar } from '../../src/ui/HomeBar';

export default function AppLayout() {
  return (
    <View style={styles.root}>
      <View style={styles.stack}>
        <Stack screenOptions={{ headerShown: true }} />
      </View>
      <HomeBar />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#f7fafc' },
  stack: { flex: 1 },
});
