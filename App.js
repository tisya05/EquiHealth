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
import TodayScreen from './src/screens/TodayScreen';
import MedicinesScreen from './src/screens/MedicinesScreen';
import MedicineFormScreen from './src/screens/MedicineFormScreen';
import ReminderManager from './src/features/meds/ReminderManager';
import MedicalAlertsScreen from './src/screens/MedicalAlertsScreen';
import DietPlansScreen from './src/screens/DietPlansScreen';
import DiseaseInfoScreen from './src/screens/DiseaseInfoScreen';
import HealthScreen from './src/screens/HealthScreen';
import ReadingFormScreen from './src/screens/ReadingFormScreen';
import AskScreen from './src/screens/AskScreen';
import SettingsScreen from './src/screens/SettingsScreen';
import FamilyScreen from './src/screens/FamilyScreen';
import JoinFamilyScreen from './src/screens/JoinFamilyScreen';
import CaregiverPatientScreen from './src/screens/CaregiverPatientScreen';
import * as ExpoLinking from 'expo-linking';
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
        name="Today"
        component={TodayScreen}
        options={{
          title: t(language, 'tabToday'),
          tabBarIcon: ({ color, size }) => <Ionicons name="home" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Medicines"
        component={MedicinesScreen}
        options={{
          title: t(language, 'tabMedicines'),
          tabBarIcon: ({ color, size }) => <Ionicons name="medkit" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="DietPlans"
        component={DietPlansScreen}
        options={{
          title: t(language, 'tabMeals'),
          tabBarIcon: ({ color, size }) => <Ionicons name="nutrition" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Health"
        component={HealthScreen}
        options={{
          title: t(language, 'tabHealth'),
          tabBarIcon: ({ color, size }) => <Ionicons name="stats-chart" color={color} size={size} />
        }}
      />
      <Tab.Screen
        name="Family"
        component={FamilyScreen}
        options={{
          title: t(language, 'tabFamily'),
          tabBarIcon: ({ color, size }) => <Ionicons name="people" color={color} size={size} />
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
    <>
    {session && profileComplete ? <ReminderManager /> : null}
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
          <Stack.Screen name="Ask" component={AskScreen} />
          <Stack.Screen name="MedicineForm" component={MedicineFormScreen} />
          <Stack.Screen name="MealReminders" component={MedicalAlertsScreen} />
          <Stack.Screen name="ReadingForm" component={ReadingFormScreen} />
          <Stack.Screen name="Settings" component={SettingsScreen} />
          <Stack.Screen name="JoinFamily" component={JoinFamilyScreen} />
          <Stack.Screen name="CaregiverPatient" component={CaregiverPatientScreen} />
        </>
      )}
    </Stack.Navigator>
    </>
  );
}

// Invite links: equihealth://invite/K7Q-4MP opens the join screen with the code
// filled in (when signed in; otherwise the person types the code).
const linking = {
  prefixes: [ExpoLinking.createURL('/'), 'equihealth://'],
  config: { screens: { JoinFamily: 'invite/:code' } }
};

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
          <NavigationContainer linking={linking}>
            <StatusBar style="dark" />
            <RootStack />
          </NavigationContainer>
        </AppProvider>
      </SessionProvider>
    </SafeAreaProvider>
  );
}
