import { useEffect, useId, useState } from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
  type TextInputInstance,
  type TextInputKeyPressEvent,
  type ViewInstance,
} from 'react-native';
import { colors, radius, shadow, space, type } from '../theme';
import { Icon } from './Icon';
import { Text } from './Text';

const LIST_MAX = 264;
const LIST_MIN = 132;

// Web only: react-native-web forwards mouse events, which React Native's types
// leave out. Preventing mousedown keeps the focus (and the on-screen keyboard)
// in the input while an option is pressed or the list is scrolled.
const keepFocus = {
  onMouseDown: (event: { preventDefault: () => void }) => event.preventDefault(),
} as object;

/**
 * A combobox that picks several tags (FR-52): the chosen ones sit in the bar as
 * removable chips and the rest are offered in a dropdown while it has focus.
 * The caller filters `options` by `value`.
 */
export function TagSearch({
  label,
  value,
  onChangeText,
  selected,
  options,
  onSelect,
  onRemove,
}: {
  label: string;
  value: string;
  onChangeText: (text: string) => void;
  selected: string[];
  options: string[];
  onSelect: (tag: string) => void;
  onRemove: (tag: string) => void;
}) {
  const id = useId();
  const listId = `${id}-list`;
  const selectedId = `${id}-selected`;
  const [focused, setFocused] = useState(false);
  // Closed with Escape while still focused; typing or an arrow opens it again.
  const [dismissed, setDismissed] = useState(false);
  // The arrowed-to option. null: the first match of typed text, or none.
  const [moved, setMoved] = useState<number | null>(null);
  const [box, setBox] = useState<ViewInstance | null>(null);
  const [input, setInput] = useState<TextInputInstance | null>(null);
  const [maxHeight, setMaxHeight] = useState(LIST_MAX);
  const open = focused && !dismissed;
  const fallback = value.trim() !== '' ? 0 : -1;
  const active = Math.min(moved ?? fallback, options.length - 1);
  const activeId = open && active >= 0 ? `${id}-option-${active}` : undefined;

  // The list ends above the on-screen keyboard and the tab bar, which would
  // paint over it (web).
  useEffect(() => {
    if (!open || Platform.OS !== 'web' || !box) return;
    const viewport = window.visualViewport;
    if (!viewport) return;
    const fit = () => {
      const bottom = (box as unknown as HTMLElement).getBoundingClientRect().bottom;
      const tabs = document.querySelector('[role="navigation"], nav');
      const end = Math.min(
        viewport.offsetTop + viewport.height,
        tabs?.getBoundingClientRect().top ?? Infinity,
      );
      // The gap also clears the "+" button, which stands above the tab bar.
      const room = end - bottom - space.xl - space.xs;
      setMaxHeight(Math.max(LIST_MIN, Math.min(LIST_MAX, room)));
    };
    fit();
    viewport.addEventListener('resize', fit);
    viewport.addEventListener('scroll', fit);
    return () => {
      viewport.removeEventListener('resize', fit);
      viewport.removeEventListener('scroll', fit);
    };
  }, [open, box, selected]);

  useEffect(() => {
    if (!activeId || Platform.OS !== 'web') return;
    document.getElementById(activeId)?.scrollIntoView({ block: 'nearest' });
  }, [activeId]);

  const choose = (tag: string) => {
    setMoved(null);
    setDismissed(false);
    onSelect(tag);
  };

  const onKeyPress = (event: TextInputKeyPressEvent) => {
    const native = event.nativeEvent as { key: string; isComposing?: boolean };
    if (native.isComposing) return;
    const { key } = native;
    if (key === 'ArrowDown' || key === 'ArrowUp') {
      event.preventDefault();
      setDismissed(false);
      if (!open || options.length === 0) return;
      const step = key === 'ArrowDown' ? 1 : -1;
      const next = active < 0 && step < 0 ? options.length - 1 : active + step;
      setMoved((next + options.length) % options.length);
    } else if (key === 'Enter') {
      // Also stops react-native-web from blurring the input.
      event.preventDefault();
      const tag = options[active];
      if (open && tag !== undefined) choose(tag);
    } else if (key === 'Escape') {
      event.preventDefault();
      if (open) setDismissed(true);
      else onChangeText('');
    }
  };

  return (
    // Above the results, so the dropdown covers them instead of pushing them down.
    <View style={{ zIndex: 10 }}>
      <View
        ref={setBox}
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          gap: space.sm,
          backgroundColor: colors.surface,
          borderRadius: radius.field,
          borderWidth: 2,
          borderColor: focused ? colors.accent : colors.control,
          paddingHorizontal: space.md,
        }}
      >
        <Icon name="search" size={18} color={colors.muted} />
        {selected.map((tag) => (
          <Pressable
            key={tag}
            role="button"
            aria-label={`Remove tag ${tag}`}
            hitSlop={4}
            onPress={(event) => {
              // From the keyboard, the focus would be lost with the chip.
              if ((event.nativeEvent as { detail?: number }).detail === 0) input?.focus();
              onRemove(tag);
            }}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: space.xs,
              minHeight: 36,
              maxWidth: 200,
              paddingHorizontal: space.md,
              borderRadius: radius.pill,
              backgroundColor: colors.accent,
            }}
          >
            <Text
              variant="small"
              numberOfLines={1}
              style={{ color: colors.onAccent, flexShrink: 1 }}
            >
              {tag}
            </Text>
            <Icon name="close" size={14} color={colors.onAccent} />
          </Pressable>
        ))}
        <TextInput
          ref={setInput}
          role="combobox"
          aria-label={label}
          aria-autocomplete="list"
          aria-expanded={open}
          aria-controls={open ? listId : undefined}
          aria-activedescendant={activeId}
          aria-describedby={selectedId}
          placeholder={selected.length === 0 ? label : ''}
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          autoComplete="off"
          value={value}
          onChangeText={(text) => {
            setMoved(null);
            setDismissed(false);
            onChangeText(text);
          }}
          onFocus={() => {
            setFocused(true);
            setDismissed(false);
          }}
          onBlur={() => {
            setFocused(false);
            setMoved(null);
          }}
          onKeyPress={onKeyPress}
          // A press reopens a list closed with Escape.
          {...({ onClick: () => setDismissed(false) } as object)}
          style={[
            type.body,
            {
              flexGrow: 1,
              flexBasis: 96,
              minWidth: 96,
              minHeight: 44,
              paddingVertical: space.sm,
              color: colors.text,
            },
          ]}
        />
      </View>
      {/* Always mounted, so screen readers announce the selection as it changes. */}
      <Text
        id={selectedId}
        aria-live="polite"
        style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', opacity: 0 }}
      >
        {selected.length > 0 ? `Selected tags: ${selected.join(', ')}` : ''}
      </Text>
      {open ? (
        <View
          {...keepFocus}
          style={[
            shadow,
            {
              position: 'absolute',
              top: '100%',
              left: 0,
              right: 0,
              marginTop: space.xs,
              backgroundColor: colors.surface,
              borderRadius: radius.field,
              borderWidth: 1,
              borderColor: colors.control,
              overflow: 'hidden',
            },
          ]}
        >
          <ScrollView
            id={listId}
            {...({ role: 'listbox' } as object)}
            aria-label="Tags"
            style={{ maxHeight }}
            keyboardShouldPersistTaps="always"
          >
            {options.map((tag, index) => (
              <Pressable
                key={tag}
                id={`${id}-option-${index}`}
                role="option"
                aria-selected={index === active}
                tabIndex={-1}
                onPress={() => choose(tag)}
                style={({ pressed }) => ({
                  minHeight: 44,
                  justifyContent: 'center',
                  paddingHorizontal: space.md,
                  backgroundColor: pressed || index === active ? colors.raised : colors.surface,
                })}
              >
                <Text numberOfLines={1}>{tag}</Text>
              </Pressable>
            ))}
          </ScrollView>
          {options.length === 0 ? (
            <Text role="status" tone="muted" style={{ padding: space.md }}>
              No tags match
            </Text>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
