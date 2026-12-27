package com.inhouse.paellas;

import android.animation.ArgbEvaluator;
import android.animation.ValueAnimator;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Typeface;
import android.graphics.drawable.RippleDrawable;
import android.text.TextUtils;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.animation.OvershootInterpolator;
import android.view.animation.PathInterpolator;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;

import androidx.core.graphics.PathParser;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;

/**
 * The phone bottom bar drawn natively, so taps, ripples and haptics feel like
 * Android rather than a web page. Same design as the page's own bar
 * (theme-mercado.css .barra-abajo), which the page hides when the user agent says
 * PaellasNav/1.
 *
 * The bar shows the sections of the screen the page is on and knows none of them
 * by name: the page sends {type:"nav", items:[{id, label, trazo, relleno}], active,
 * visible}, where trazo and relleno are the outlined and filled icon as SVG path
 * data (Material, viewBox "0 -960 960 960"). A new section or icon on the web needs
 * no new APK. Each tap calls window.paellasNav(id); the mark moves when the page
 * reports the change, so it never points at a screen that did not open.
 */
final class NativeNav extends FrameLayout {
    /** Same height as the page's bar, whose room the page already reserves. */
    static final int HEIGHT_DP = 60;

    interface Listener {
        void onTab(String id);
    }

    private final int ink;
    private final int idle;
    private final Paint line = new Paint();
    private final LinearLayout row;
    private final List<Tab> tabs = new ArrayList<>();
    private String itemsKey = "";
    private Listener listener;
    private String active = "";
    private boolean shown = true;

    NativeNav(Context context) {
        super(context);
        ink = context.getColor(R.color.nav_ink);
        idle = context.getColor(R.color.nav_idle);
        line.setColor(context.getColor(R.color.nav_line));
        setBackgroundColor(context.getColor(R.color.nav_background));
        // Empty parts of the bar must not reach the page behind it.
        setClickable(true);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        row = new LinearLayout(context);
        row.setOrientation(LinearLayout.HORIZONTAL);
        row.setPadding(dp(4), 0, dp(4), 0);
        addView(row, new LayoutParams(LayoutParams.MATCH_PARENT, dp(HEIGHT_DP), Gravity.TOP));
    }

    void setListener(Listener listener) {
        this.listener = listener;
    }

    int tabCount() {
        return tabs.size();
    }

    /** Rebuilds the tabs when the page's list changes (another screen). */
    void setItems(JSONArray items) {
        String key = items == null ? "" : items.toString();
        if (key.equals(itemsKey)) return;
        itemsKey = key;
        for (Tab tab : tabs) if (tab.tint != null) tab.tint.cancel();
        row.removeAllViews();
        tabs.clear();
        active = "";
        for (int i = 0; items != null && i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item == null) continue;
            Tab tab = new Tab(getContext(), item);
            tabs.add(tab);
            row.addView(tab, new LinearLayout.LayoutParams(0, LayoutParams.MATCH_PARENT, 1f));
        }
    }

    /** Marks tab {@code id}; an unknown id leaves no tab marked. */
    void select(String id) {
        if (id.equals(active)) return;
        boolean animate = !active.isEmpty() && shown && isLaidOut();
        active = id;
        for (Tab tab : tabs) tab.mark(tab.id.equals(id), animate);
    }

    /** Slides the bar out of the way (dialogs, an open group, the keyboard) and back. */
    void setShown(boolean show) {
        if (show == shown) return;
        shown = show;
        animate().cancel();
        if (show) {
            setVisibility(VISIBLE);
            animate().translationY(0).setDuration(220).setInterpolator(EASE).withEndAction(null).start();
        } else {
            animate().translationY(Math.max(getHeight(), dp(HEIGHT_DP))).setDuration(160).setInterpolator(EASE)
                    .withEndAction(() -> { if (!shown) setVisibility(INVISIBLE); }).start();
        }
    }

    @Override
    protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        canvas.drawRect(0, 0, getWidth(), Math.max(1, dp(1)), line);
    }

    /** One section: its icon over its name. */
    @SuppressLint({"ClickableViewAccessibility", "ViewConstructor"})
    private final class Tab extends LinearLayout {
        final String id;
        final IconView icon;
        final TextView label;
        ValueAnimator tint;

        Tab(Context context, JSONObject item) {
            super(context);
            id = item.optString("id");
            setOrientation(VERTICAL);
            setGravity(Gravity.CENTER);
            setFocusable(true);
            setContentDescription(item.optString("label"));
            RippleDrawable ripple = new RippleDrawable(ColorStateList.valueOf(getContext().getColor(R.color.nav_ripple)), null, null);
            ripple.setRadius(dp(36));
            setBackground(ripple);

            icon = new IconView(context, item.optString("trazo"), item.optString("relleno"));
            addView(icon, new LayoutParams(dp(24), dp(24)));

            label = new TextView(context);
            label.setText(item.optString("label"));
            // Larger system text is followed as far as the bar has room for it.
            float scale = Math.min(getResources().getConfiguration().fontScale, 1.3f);
            label.setTextSize(TypedValue.COMPLEX_UNIT_DIP, 12.5f * scale);
            label.setIncludeFontPadding(false);
            label.setSingleLine(true);
            label.setEllipsize(TextUtils.TruncateAt.END);
            label.setGravity(Gravity.CENTER);
            LayoutParams params = new LayoutParams(LayoutParams.WRAP_CONTENT, LayoutParams.WRAP_CONTENT);
            params.topMargin = dp(3);
            addView(label, params);
            mark(false, false);

            // Pressed tabs sink a little and spring back, like a physical key.
            setOnTouchListener((view, event) -> {
                if (event.getActionMasked() == MotionEvent.ACTION_DOWN) {
                    icon.animate().scaleX(.88f).scaleY(.88f).setDuration(70).setInterpolator(EASE).start();
                } else if (event.getActionMasked() == MotionEvent.ACTION_UP || event.getActionMasked() == MotionEvent.ACTION_CANCEL) {
                    icon.animate().scaleX(1f).scaleY(1f).setDuration(240).setInterpolator(new OvershootInterpolator(3f)).start();
                }
                return false;
            });
            setOnClickListener(view -> {
                Haptics.tap(view, "tap");
                if (listener != null) listener.onTab(id);
            });
        }

        void mark(boolean on, boolean animate) {
            setSelected(on);
            icon.setFilled(on);
            label.setTypeface(on ? BOLD : MEDIUM);
            int target = on ? ink : idle;
            if (tint != null) tint.cancel();
            if (!animate) {
                paint(target);
                return;
            }
            tint = ValueAnimator.ofObject(new ArgbEvaluator(), label.getCurrentTextColor(), target);
            tint.setDuration(150);
            tint.addUpdateListener(a -> paint((int) a.getAnimatedValue()));
            tint.start();
        }

        private void paint(int color) {
            icon.setColor(color);
            label.setTextColor(color);
        }
    }

    /** A Material icon from its path data; nothing is drawn if it cannot be read. */
    @SuppressLint("ViewConstructor")
    private static final class IconView extends View {
        private static final float BOX = 960f;
        private final Path outline;
        private final Path solid;
        private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
        private boolean filled;

        IconView(Context context, String outline, String solid) {
            super(context);
            this.outline = parse(outline);
            this.solid = parse(solid);
        }

        private static Path parse(String data) {
            try {
                Path path = PathParser.createPathFromPathData(data);
                return path == null ? new Path() : path;
            } catch (RuntimeException error) {
                return new Path();
            }
        }

        void setFilled(boolean filled) {
            this.filled = filled;
            invalidate();
        }

        void setColor(int color) {
            paint.setColor(color);
            invalidate();
        }

        @Override
        protected void onDraw(Canvas canvas) {
            float scale = getWidth() / BOX;
            canvas.scale(scale, scale);
            canvas.translate(0, BOX);
            canvas.drawPath(filled && !solid.isEmpty() ? solid : outline, paint);
        }
    }

    private static final Typeface MEDIUM = Typeface.create("sans-serif-medium", Typeface.NORMAL);
    private static final Typeface BOLD = Typeface.create("sans-serif", Typeface.BOLD);
    static final PathInterpolator EASE = new PathInterpolator(.2f, .9f, .3f, 1f);

    private int dp(int value) {
        return Math.round(value * getResources().getDisplayMetrics().density);
    }
}
