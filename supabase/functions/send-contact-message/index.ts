import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { clean, corsHeaders, EMAIL_RE, json } from '../_shared/cors.ts';

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const payload = await req.json().catch(() => ({}));

    const name = clean(payload.name, 100);
    const email = clean(payload.email, 255).toLowerCase();
    const message = clean(payload.message, 5000);
    const phone = clean(payload.phone, 40);
    const subject = clean(payload.subject, 150) || 'General Inquiry';
    const projectType = clean(payload.project_type, 100);
    const estimatedBudget = clean(payload.estimated_budget, 100);
    const source = clean(payload.source, 50) || 'contact_form';
    const promoCode = clean(payload.promo_code, 60).toUpperCase();

    if (!name || !email || !message) {
      return json({ error: 'Name, email, and message are required.' }, 400);
    }
    if (!EMAIL_RE.test(email)) {
      return json({ error: 'Please enter a valid email address.' }, 400);
    }

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    );

    const [{ data, error }, profileRes] = await Promise.all([
      supabase
        .from('contact_messages')
        .insert({
          name,
          email,
          phone: phone || null,
          subject,
          message,
          project_type: projectType || null,
          estimated_budget: estimatedBudget || null,
          source,
        })
        .select('id')
        .single(),
      supabase.from('profile').select('name').eq('id', 1).maybeSingle(),
    ]);

    if (error || !data) {
      console.error('contact_messages insert failed:', error?.message);
      return json({ error: 'Could not save your message. Please try again.' }, 500);
    }

    if (promoCode) {
      await supabase
        .rpc('redeem_promo_code', { _code: promoCode })
        .then(() => undefined, () => undefined);
    }

    await supabase
      .from('analytics_events')
      .insert({
        event_type: 'contact_submit',
        path: '/#contact',
        metadata: {
          source,
          project_type: projectType || null,
          promo_code: promoCode || null,
        },
      })
      .then(() => undefined, () => undefined);

    const ownerName = profileRes.data?.name?.trim() || 'the portfolio owner';

    return json({
      id: data.id,
      message: `Thank you for reaching out! Your message has been received and ${ownerName} will respond shortly.`,
    });
  } catch (err) {
    console.error('send-contact-message failed:', err);
    return json({ error: 'Unexpected error while submitting your inquiry. Please try again.' }, 500);
  }
});
