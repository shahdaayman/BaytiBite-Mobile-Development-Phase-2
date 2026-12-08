import '../global.css';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { AppProvider } from '../src/providers/AppProvider';
import {useSession} from '../src/services/api';
import {canEnterRoleGroup} from '../src/utils/roleRouting';

export default function RootLayout() {
  return (
    <AppProvider>
      <AppNavigator/>
    </AppProvider>
  );
}
function AppNavigator(){const session=useSession();return <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#FFF8EC' },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Protected guard={!session}>
          <Stack.Screen name="index"/>
          <Stack.Screen name="signup"/>
          <Stack.Screen name="verify-email"/>
          <Stack.Screen name="forgot-password"/><Stack.Screen name="password-reset-otp"/><Stack.Screen name="reset-password"/>
        </Stack.Protected>
        <Stack.Protected guard={!!session?.user.role&&canEnterRoleGroup(session.user.role,'customer')}>
          <Stack.Screen name="(tabs)"/>
          <Stack.Screen name="addresses"/><Stack.Screen name="cart"/><Stack.Screen name="checkout"/><Stack.Screen name="favorites"/><Stack.Screen name="payments"/><Stack.Screen name="settings"/><Stack.Screen name="support"/><Stack.Screen name="support-faq"/><Stack.Screen name="support-create"/><Stack.Screen name="support-tickets"/><Stack.Screen name="support-ticket/[id]"/><Stack.Screen name="kitchen/[id]"/><Stack.Screen name="meal/[id]"/><Stack.Screen name="tracking/[id]"/><Stack.Screen name="review"/><Stack.Screen name="legal/[document]"/>
        </Stack.Protected>
        <Stack.Protected guard={!!session?.user.role&&canEnterRoleGroup(session.user.role,'admin')}><Stack.Screen name="(admin)"/></Stack.Protected>
        <Stack.Protected guard={!!session}><Stack.Screen name="change-password"/></Stack.Protected>
      </Stack>
    </>;
}
