import React from 'react';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
// Import only the weights the app uses, so unused font files aren't bundled.
import { AtkinsonHyperlegibleNext_400Regular } from '@expo-google-fonts/atkinson-hyperlegible-next/400Regular';
import { AtkinsonHyperlegibleNext_500Medium } from '@expo-google-fonts/atkinson-hyperlegible-next/500Medium';
import { AtkinsonHyperlegibleNext_600SemiBold } from '@expo-google-fonts/atkinson-hyperlegible-next/600SemiBold';
import { AtkinsonHyperlegibleNext_700Bold } from '@expo-google-fonts/atkinson-hyperlegible-next/700Bold';
import { ActivityIndicator, Text, View } from 'react-native';
import { AppProvider } from './src/context/AppContext';
import { SessionProvider, useSession } from './src/context/SessionContext';
import LanguageScreen from './src/screens/LanguageScreen';
import SignInScreen from './src/screens/SignInScreen';
import ProfileSetupScreen from './src/screens/ProfileSetupScreen';
import HomeScreen from './src/screens/HomeScreen';
import ConditionsScreen from './src/screens/ConditionsScreen';
import MedicalAlertsScreen from './src/screens/MedicalAlertsScreen';
import DietPlansScreen from './src/screens/DietPlansScreen';
import DiseaseInfoScreen from './src/screens/DiseaseInfoScreen';
import AllLogsScreen from './src/screens/AllLogsScreen';
import AskScreen from './src/screens/AskScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import { t } from './src/i18n/translations';
import { useApp } from './src/context/AppContext';
import { colors, fonts, scale, spacing } from './src/theme';
import { Button } from './src/components/ui';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();

function MainTabs() {
  const { language } = useApp();
  const insets = useSafeAreaInsets();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.blue,
        tabBarInactiveTintColor: colors.textMuted,
        tabBarStyle: {
          backgroundColor: colors.background,
          borderTopColor: colors.border,
          borderTopWidth: 1,
          height: scale(64) + insets.bottom,
          paddingTop: scale(6),
          paddingBottom: Math.max(insets.bottom, scale(8))
        },
        tabBarLabelStyle: {
          fontFamily: fonts.medium,
          fontSize: scale(12)
        }
      }}
    >
      <Tab.Screen
        name="HomeTab"
        component={HomeScreen}
        options={{
          title: t(language, 'tabHome'),
          tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Conditions"
        component={ConditionsScreen}
        options={{
          title: t(language, 'tabConditions'),
          tabBarIcon: ({ color, size }) => <Ionicons name="pulse" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="DietPlans"
        component={DietPlansScreen}
        options={{
          title: t(language, 'tabDiet'),
          tabBarIcon: ({ color, size }) => <Ionicons name="nutrition" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="MedicalAlerts"
        component={MedicalAlertsScreen}
        options={{
          title: t(language, 'tabAlerts'),
          tabBarIcon: ({ color, size }) => <Ionicons name="notifications" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: t(language, 'tabSettings'),
          tabBarIcon: ({ color, size }) => <Ionicons name="settings" color={color} size={size} />
        }}
      />
    </Tab.Navigator>
  );
}

// Shown right after sign-in until the profile has synced down.
function LoadingProfile() {
  const { language } = useApp();
  const { syncStatus, engine, signOut } = useSession();
  const failed = !!syncStatus?.lastError && !syncStatus?.syncing;
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl, gap: spacing.lg, backgroundColor: colors.background }}>
      {failed ? (
        <>
          <Text style={{ fontFamily: fonts.regular, fontSize: scale(17), color: colors.text, textAlign: 'center' }}>
            {t(language, 'authErrorNetwork')}
          </Text>
          <Button label={t(language, 'continue')} icon="refresh" onPress={() => engine?.sync()} style={{ alignSelf: 'stretch' }} />
          <Button variant="quiet" label={t(language, 'signOut')} onPress={() => signOut({ force: true })} />
        </>
      ) : (
        <ActivityIndicator size="large" color={colors.blue} />
      )}
    </View>
  );
}

function RootStack() {
  const { session } = useSession();
  const { isReady, profile, profileComplete } = useApp();
  if (!isReady) return null;

  return (
    <Stack.Navigator
      screenOptions={{
        headerStyle: { backgroundColor: colors.background },
        headerTintColor: colors.blueText,
        headerTitleStyle: { fontFamily: fonts.semibold, fontSize: scale(18), color: colors.text },
        headerBackButtonDisplayMode: 'minimal',
        contentStyle: { backgroundColor: colors.background }
      }}
    >
      {!session ? (
        <>
          <Stack.Screen name="Language" component={LanguageScreen} options={{ headerShown: false }} />
          <Stack.Screen name="SignIn" component={SignInScreen} />
        </>
      ) : !profile ? (
        <Stack.Screen name="LoadingProfile" component={LoadingProfile} options={{ headerShown: false }} />
      ) : !profileComplete ? (
        <Stack.Screen name="ProfileSetup" component={ProfileSetupScreen} />
      ) : (
        <>
          <Stack.Screen name="MainTabs" component={MainTabs} options={{ headerShown: false }} />
          <Stack.Screen name="DiseaseInfo" component={DiseaseInfoScreen} />
          <Stack.Screen name="AllLogs" component={AllLogsScreen} />
          <Stack.Screen name="Ask" component={AskScreen} />
        </>
      )}
    </Stack.Navigator>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({
    AtkinsonHyperlegibleNext_400Regular,
    AtkinsonHyperlegibleNext_500Medium,
    AtkinsonHyperlegibleNext_600SemiBold,
    AtkinsonHyperlegibleNext_700Bold
  });

  if (!fontsLoaded) return null;

  return (
    <SafeAreaProvider>
      <SessionProvider>
        <AppProvider>
          <NavigationContainer>
            <StatusBar style="dark" />
            <RootStack />
          </NavigationContainer>
        </AppProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
