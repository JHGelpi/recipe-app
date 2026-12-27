import { useState } from 'react';
import { View } from 'react-native';
import { dismissReminder, reminderDue, turnOffReminders } from '../photos/cleanupReminder';
import { settingsStorage } from '../settings/start';
import { space } from '../theme';
import { Banner, Button, Text } from '../ui';

/** FR-50: shown on a recipe just saved from photos chosen on this device. */
export function PhotoCleanupReminder({ recipeId }: { recipeId: string }) {
  const [shown, setShown] = useState(() => reminderDue(settingsStorage(), recipeId));
  if (!shown) return null;
  return (
    <Banner>
      <View style={{ gap: space.sm }}>
        <Text>
          Dishkept has its own copy of the pages. If you no longer want the originals, you can
          delete them in your Photos app.
        </Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: space.sm }}>
          <Button
            variant="ghost"
            label="OK"
            onPress={() => {
              dismissReminder(settingsStorage(), recipeId);
              setShown(false);
            }}
          />
          <Button
            variant="ghost"
            label="Don't remind me again"
            onPress={() => {
              turnOffReminders(settingsStorage());
              setShown(false);
            }}
          />
        </View>
      </View>
    </Banner>
  );
}
