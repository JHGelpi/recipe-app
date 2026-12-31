import { usePowerSync } from '@powersync/react';
import {
  householdPhrase,
  sourceLine,
  timesLine,
  type DuplicateMatch,
  type ShareSnapshot,
} from '@recipe-app/domain';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Image, View } from 'react-native';
import { config } from '../config';
import { useNetworkOnline } from '../db/useNetworkOnline';
import { withSession } from '../imports/api';
import { findLocalDuplicates } from '../recipes/duplicates';
import { canWrite } from '../session/claims';
import { useSession } from '../session/SessionProvider';
import { readShare, saveShare, SHARE_MESSAGES } from '../sharing/api';
import { setPendingShare, setSavedFlash, takePendingShare } from '../sharing/pending';
import { syncedBy } from '../sharing/waitForSync';
import { colors, radius, space } from '../theme';
import { DuplicateWarning } from '../components/DuplicateWarning';
import { NutritionCard } from '../components/NutritionCard';
import { Banner, Button, Card, LinkedText, Screen, Text } from '../ui';

// eslint-disable-next-line @typescript-eslint/no-require-imports -- Metro asset
const MARK = require('../../assets/brand/mark.png');

const NOT_SAVED = "This recipe wasn't saved. Press Save to my recipes to try again.";

/** FR-27: a shared recipe, readable by anyone with the link. */
export function SharedRecipeScreen({ code }: { code: string }) {
  const { state } = useSession();
  const db = usePowerSync();
  const online = useNetworkOnline();
  const [share, setShare] = useState<{
    snapshot: ShareSnapshot;
    hasPhoto: boolean;
    own: boolean;
  } | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  // FR-14: the household already has this recipe; asked before save_share runs.
  const [duplicates, setDuplicates] = useState<DuplicateMatch[]>([]);
  const [attempt, setAttempt] = useState(0);
  const signedIn = state.status === 'signedIn';

  // Save was pressed signed out, and the person is back signed in: save without
  // a second press. The entry is taken at once, even offline (so the list does
  // not send them back here), so a reload or going back never saves again.
  const autoSave = useRef(false);
  const taken = useRef(false);
  useEffect(() => {
    if (taken.current) return;
    taken.current = true;
    const pending = takePendingShare();
    if (!signedIn || pending?.code !== code) return;
    if (online) autoSave.current = true;
    else setMessage(NOT_SAVED);
  }, [code, signedIn, online]);

  // Leaving the page stops a save still waiting for the first sync.
  const leave = useRef(new AbortController());
  useEffect(() => {
    leave.current = new AbortController();
    return () => leave.current.abort();
  }, []);

  useEffect(() => {
    // A save that could not start is left to the button, not run later.
    const drop = () => {
      if (!autoSave.current) return;
      autoSave.current = false;
      setMessage(NOT_SAVED);
    };
    if (!online) {
      setStatus('offline');
      drop();
      return;
    }
    let live = true;
    void (async () => {
      // Signed in, the token only tells whether the share is from this household.
      const result =
        (signedIn
          ? await withSession((deps) => readShare(code, deps.fetch, deps.apiUrl, deps.token))
          : null) ?? (await readShare(code, (input, init) => fetch(input, init), config.apiUrl));
      if (!live) return;
      if (result.ok) {
        setShare({ snapshot: result.snapshot, hasPhoto: result.hasPhoto, own: result.own });
        setStatus(null);
      } else {
        setStatus(result.status);
        drop();
      }
    })();
    return () => {
      live = false;
    };
  }, [code, online, signedIn, attempt]);

  // A phone can report a connection it does not have: try again while it lasts.
  useEffect(() => {
    if (status !== 'offline' || !online) return;
    const timer = setTimeout(() => setAttempt((value) => value + 1), 5_000);
    return () => clearTimeout(timer);
  }, [status, online]);

  useEffect(() => {
    if (!autoSave.current || !share || state.status !== 'signedIn') return;
    autoSave.current = false;
    if (!share.own) void save(false, true);
    // `save` is this render's, with the share and claims just loaded.
  }, [share, state.status]);

  async function save(anyway = false, afterSignIn = false) {
    if (!share || saving) return;
    if (state.status !== 'signedIn') {
      setPendingShare({ code, title: share.snapshot.title });
      router.push('/sign-in');
      return;
    }
    if (state.claims && !canWrite(state.claims.role)) {
      setMessage(SHARE_MESSAGES.forbidden!);
      return;
    }
    setSaving(true);
    setMessage(null);
    if (afterSignIn) {
      // The household's recipes may still be arriving on this device.
      const signal = leave.current.signal;
      const synced = await syncedBy(db, signal);
      if (signal.aborted) return;
      if (!synced) {
        setSaving(false);
        setMessage(NOT_SAVED);
        return;
      }
    }
    if (!anyway) {
      // This device holds the household's recipes and the snapshot; nothing new is fetched.
      const matches = await findLocalDuplicates(db, share.snapshot);
      if (matches.length > 0) {
        setDuplicates(matches);
        setSaving(false);
        return;
      }
    }
    setDuplicates([]);
    const result = await withSession((deps) => saveShare(code, deps));
    setSaving(false);
    if (!result?.ok) {
      setMessage(result?.message ?? 'Opening a shared recipe needs a connection');
      return;
    }
    setSavedFlash();
    router.replace(`/recipe/${result.value.recipe_id}`);
  }

  if (status === 'offline')
    return (
      <Screen>
        <Text>Opening a shared recipe needs a connection</Text>
      </Screen>
    );
  if (status === 'error')
    return (
      <Screen>
        <Text>Couldn't load this page. Try again.</Text>
        <Button label="Try again" onPress={() => setAttempt((value) => value + 1)} />
      </Screen>
    );
  if (status)
    return (
      <Screen>
        <Text>This recipe is no longer shared</Text>
      </Screen>
    );
  if (!share) return <ActivityIndicator color={colors.accent} style={{ padding: space.lg }} />;
  const recipe = share.snapshot;
  const times = timesLine(recipe);
  const source = sourceLine(recipe);
  return (
    <Screen>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space.sm }}>
        <Image source={MARK} aria-hidden style={{ width: 32, height: 32 }} />
        <Text variant="h3">Dishkept</Text>
      </View>
      <View style={{ gap: space.xs }}>
        <Text role="heading" aria-level={1} variant="h1">
          {recipe.title}
        </Text>
        <Text tone="muted">
          Shared from {householdPhrase(recipe.household_name, 'another Dishkept household')}
        </Text>
      </View>
      {share.own ? (
        <Banner>{SHARE_MESSAGES.own_household!}</Banner>
      ) : (
        <Card title="Want to keep this recipe?">
          <Text>Save a copy to your own household&apos;s recipes.</Text>
          <Button
            full
            label="Save to my recipes"
            aria-disabled={saving}
            disabled={saving}
            onPress={() => void save()}
          />
          {/* Always mounted, so screen readers announce it. */}
          <Text variant="small" tone="muted" aria-live="polite">
            {saving ? 'Saving…' : ''}
          </Text>
          <DuplicateWarning matches={duplicates}>
            <Button
              variant="secondary"
              label="Save anyway"
              aria-disabled={saving}
              onPress={() => void save(true)}
            />
            <Button variant="ghost" label="Cancel" onPress={() => setDuplicates([])} />
          </DuplicateWarning>
          {message ? (
            <Banner tone="danger" role="alert">
              {message}
            </Banner>
          ) : null}
        </Card>
      )}
      {share.hasPhoto ? (
        <Image
          source={{ uri: `${config.apiUrl}/shares/${encodeURIComponent(code)}/photo` }}
          accessibilityLabel="Dish photo"
          resizeMode="cover"
          style={{ width: '100%', aspectRatio: 4 / 3, borderRadius: radius.card }}
        />
      ) : null}
      {times ? <Text tone="muted">{times}</Text> : null}
      {recipe.ingredients.length > 0 ? (
        <Card title="Ingredients">
          {recipe.ingredients.map((item) => (
            <Text
              key={item.id}
              variant={item.heading ? 'h3' : 'body'}
              style={item.heading ? { marginTop: space.sm } : undefined}
            >
              {item.raw}
            </Text>
          ))}
        </Card>
      ) : null}
      {recipe.steps.length > 0 ? (
        <Card title="Steps">
          {recipe.steps.map((step, index) => (
            <Text key={step.id}>
              {index + 1}. {step.text}
            </Text>
          ))}
        </Card>
      ) : null}
      <NutritionCard nutrition={recipe.nutrition} />
      {recipe.notes ? (
        <Card title="Notes">
          <LinkedText>{recipe.notes}</LinkedText>
        </Card>
      ) : null}
      {source ? <Text tone="muted">{source}</Text> : null}
    </Screen>
  );
}
