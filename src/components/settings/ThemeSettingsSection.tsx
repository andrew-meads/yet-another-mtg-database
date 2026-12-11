"use client";

import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useAppearanceSettings } from "@/context/SettingsContext";
import { APP_THEMES, AppThemeInfo, normalizeAppTheme } from "@/lib/appThemes";

/** Half of a theme's preview: a scrap of page with a line of text and a primary button. */
function SwatchHalf({ colours }: { colours: AppThemeInfo["light"] }) {
  return (
    <div
      className="flex flex-1 flex-col justify-end gap-1.5 p-2.5"
      style={{ background: colours.background }}
    >
      <span className="h-1.5 w-3/4 rounded-full" style={{ background: colours.foreground }} />
      <span className="h-3 w-1/2 rounded-sm" style={{ background: colours.primary }} />
    </div>
  );
}

/** A theme's light and dark ground side by side, with its mana symbol. */
function ThemeSwatch({ theme }: { theme: AppThemeInfo }) {
  return (
    <div
      aria-hidden
      className="relative flex h-16 overflow-hidden rounded-md ring-1 ring-black/10 dark:ring-white/15"
    >
      <SwatchHalf colours={theme.light} />
      <SwatchHalf colours={theme.dark} />
      {theme.symbol && (
        <span
          className="absolute top-2 left-2 grid size-6 place-items-center rounded-full text-[0.8rem] text-[#160f0a] shadow-[-1px_1px_0_rgb(0_0_0/0.45)]"
          style={{ background: theme.symbol.fill }}
        >
          {/* mana-font's global classes, loaded by themes.css. */}
          {/* eslint-disable-next-line tailwindcss/no-custom-classname */}
          <i className={`ms ${theme.symbol.className}`} />
        </span>
      )}
    </div>
  );
}

/**
 * The colour theme: the plain default or one of the mana family. Applies immediately
 * (live preview) and is synced to the account like the other settings; light and dark
 * mode stay with the app bar's toggle, and every theme has both.
 */
export default function ThemeSettingsSection() {
  const { appearance, setAppearance } = useAppearanceSettings();

  return (
    <Card>
      <CardHeader>
        <CardTitle id="theme-settings-title">Theme</CardTitle>
        <CardDescription>
          The colours and lettering of the whole app. Every theme has a light and a dark mode;
          switch between them from the app bar.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <RadioGroup
          aria-labelledby="theme-settings-title"
          value={appearance.theme}
          onValueChange={(value) => setAppearance({ theme: normalizeAppTheme(value) })}
          className="grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-4"
        >
          {APP_THEMES.map((theme) => (
            <label
              key={theme.id}
              htmlFor={`app-theme-${theme.id}`}
              data-testid={`app-theme-option-${theme.id}`}
              className="border-border hover:bg-accent/50 has-[[data-state=checked]]:border-primary has-[[data-state=checked]]:ring-primary/30 flex cursor-pointer flex-col gap-3 rounded-lg border p-3 transition-colors has-[[data-state=checked]]:ring-2"
            >
              <ThemeSwatch theme={theme} />
              <span className="flex items-start gap-2.5">
                <RadioGroupItem
                  id={`app-theme-${theme.id}`}
                  value={theme.id}
                  aria-labelledby={`app-theme-${theme.id}-name`}
                  aria-describedby={`app-theme-${theme.id}-description`}
                  className="mt-0.5"
                />
                <span className="flex flex-col gap-0.5">
                  <span
                    id={`app-theme-${theme.id}-name`}
                    className="text-sm leading-none font-medium"
                  >
                    {theme.name}
                  </span>
                  <span
                    id={`app-theme-${theme.id}-description`}
                    className="text-muted-foreground text-sm"
                  >
                    {theme.description}
                  </span>
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </CardContent>
    </Card>
  );
}
