import { Stack } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';
import { Text } from '@/ui/text';
import { useAuth } from '@/auth/auth-context';
import { COMPANY } from '@/lib/company';
import { callSupport, emailSupport, openSite, requestAccountDeletion, whatsappSupport } from '@/lib/links';
import { Button, Card } from '@/ui/components';
import { colors, space } from '@/ui/theme';

export default function ContactScreen() {
  const { user } = useAuth();
  return (
    <ScrollView contentContainerStyle={st.wrap}>
      <Stack.Screen options={{ title: 'Contact and support' }} />
      <Card title="Athlete support">
        <Text style={st.body}>{COMPANY.hours}</Text>
        <Button title={`Call ${COMPANY.phone}`} onPress={callSupport} style={st.btn} />
        {COMPANY.whatsapp ? <Button title="Message on WhatsApp" variant="secondary" onPress={whatsappSupport} style={st.btn} /> : null}
        <Button title={`Email ${COMPANY.email}`} variant="secondary" onPress={() => emailSupport()} style={st.btn} />
      </Card>

      <Card title="Grievance officer">
        <Text style={st.body}>
          {COMPANY.grievanceOfficer.name}, {COMPANY.grievanceOfficer.designation}
          {'\n'}
          {COMPANY.legalName}
          {'\n'}
          {COMPANY.addressLines.join('\n')}
        </Text>
        <Text style={st.note}>Under the Digital Personal Data Protection Act, 2023. Write to {COMPANY.email} with “Grievance” in the subject.</Text>
      </Card>

      <Card title="Your data">
        <Text style={st.body}>You can ask us to access, correct or delete your data at any time. See our privacy policy for details.</Text>
        <Button title="Privacy policy" variant="secondary" onPress={() => openSite('/privacy')} style={st.btn} />
        <Button title="Request account deletion" variant="ghost" onPress={() => requestAccountDeletion({ phone: user?.phone, signedIn: !!user })} style={st.btn} />
      </Card>
    </ScrollView>
  );
}

const st = StyleSheet.create({
  wrap: { padding: space.lg, gap: space.lg, paddingBottom: space.xxl },
  body: { fontSize: 15, lineHeight: 22, color: colors.slate700 },
  note: { fontSize: 13, lineHeight: 19, color: colors.slate500, marginTop: space.sm },
  btn: { marginTop: space.md },
});
