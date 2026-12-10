import { createClient } from 'https://esm.sh/@supabase/supabase-js@2.58.0';
import { clean, corsHeaders, json } from '../_shared/cors.ts';

interface KnowledgeRow {
  id: number;
  category: string;
  trigger_keywords: string;
  question: string;
  answer: string;
  is_active?: boolean;
}

interface ChatbotConfig {
  enabled?: boolean;
  bot_name?: string;
  welcome_message?: string;
  fallback_message?: string;
  suggested_prompts?: string[];
}

const followUps = (category: string): string[] => {
  switch (category) {
    case 'about':
      return ['What are your key projects?', 'What technologies do you use?', 'Are you available for hire?'];
    case 'projects':
      return ['Tell me about your tech stack', 'What are your rates?', 'How can I contact you?'];
    case 'skills':
      return ['Show me projects', 'Check services & pricing', 'How can I contact you?'];
    case 'services':
      return ['Are you available for work?', 'How do we get started?', 'Contact directly'];
    case 'availability':
      return ['What are your rates & services?', 'Start a project inquiry', 'How can I contact you?'];
    case 'contact':
      return ['Download CV', 'What are your key projects?', 'What are your rates?'];
    case 'experience':
      return ['What projects have you built?', 'Tell me about your skills', 'Download CV'];
    case 'certificates':
      return ['Tell me about work experience', 'What projects have you built?', 'How can I contact you?'];
    case 'testimonials':
      return ['What services do you offer?', 'View projects', 'Start a project inquiry'];
    case 'cv':
      return ['Tell me about work experience', 'What projects have you built?', 'Contact me'];
    default:
      return ['What projects have you built?', 'Tell me about your skills', 'What are your rates & services?', 'How can I get in touch?'];
  }
};

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });

  try {
    const payload = await req.json().catch(() => ({}));
    const message = clean(payload.message, 1000);
    const sessionId = clean(payload.session_id, 120);
    if (!message) return json({ error: 'Message cannot be empty.' }, 400);

    const query = message.toLowerCase();

    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '',
      { auth: { persistSession: false } },
    );

    const [
      profileRes,
      projectsRes,
      skillsRes,
      servicesRes,
      experiencesRes,
      certificatesRes,
      testimonialsRes,
      knowledgeRes,
      settingsRes,
    ] = await Promise.all([
      supabase.from('profile').select('*').eq('id', 1).maybeSingle(),
      supabase
        .from('projects')
        .select('title, category, short_description, technologies, live_url')
        .order('order_index')
        .limit(10),
      supabase.from('skills').select('name, category, percentage, featured').order('order_index'),
      supabase
        .from('services')
        .select('title, category, starting_price, timeline_estimate, description, is_active')
        .eq('is_active', true)
        .order('order_index'),
      supabase
        .from('experiences')
        .select('title, company_or_school, period, type')
        .order('order_index'),
      supabase.from('certificates').select('title, issuer, year').order('order_index').limit(8),
      supabase
        .from('testimonials')
        .select('name, role, company, rating, text')
        .eq('status', 'approved')
        .order('id', { ascending: false })
        .limit(5),
      supabase
        .from('chatbot_knowledge')
        .select('id, category, trigger_keywords, question, answer, is_active')
        .eq('is_active', true)
        .order('order_index'),
      supabase.from('site_settings').select('working_hours, timezone, chatbot_config').eq('id', 1).maybeSingle(),
    ]);

    const profile = profileRes.data ?? {};
    const projects = projectsRes.data ?? [];
    const skills = skillsRes.data ?? [];
    const services = servicesRes.data ?? [];
    const experiences = experiencesRes.data ?? [];
    const certificates = certificatesRes.data ?? [];
    const testimonials = testimonialsRes.data ?? [];
    const knowledge = (knowledgeRes.data ?? []) as KnowledgeRow[];
    const settings = settingsRes.data;
    const chatbotConfig = ((settings?.chatbot_config ?? {}) as ChatbotConfig) || {};
    const ownerName = (profile.name as string | undefined)?.trim() || 'the portfolio owner';
    const configuredPrompts = Array.isArray(chatbotConfig.suggested_prompts)
      ? chatbotConfig.suggested_prompts.filter((p) => typeof p === 'string' && p.trim())
      : [];

    if (chatbotConfig.enabled === false) {
      return json({
        reply: 'The interactive assistant is currently paused by the owner. Please use the Contact form to send your inquiry directly.',
        category: 'offline',
        suggestions: [],
      });
    }

    const logInteraction = async (
      reply: string,
      category: string,
      suggestions: string[],
      matchedSource: string,
      matchedKbId: number | null = null,
    ) => {
      await supabase
        .from('chatbot_logs')
        .insert({
          session_id: sessionId,
          user_message: message,
          bot_reply: reply,
          matched_source: matchedSource,
          matched_kb_id: matchedKbId,
          suggestions,
        })
        .then(() => undefined, () => undefined);

      return json({ reply, category, suggestions });
    };

    // 1) Admin-curated active knowledge base weighted by keyword + question match score.
    let best: KnowledgeRow | null = null;
    let bestScore = 0;
    const queryWords = query.split(/\s+/).filter((w) => w.length >= 3);

    for (const kb of knowledge) {
      if (kb.is_active === false) continue;
      const keywords = (kb.trigger_keywords ?? '').toLowerCase().split(',').map((k) => k.trim());
      let score = 0;
      for (const kw of keywords) {
        if (kw && query.includes(kw)) score += Math.max(4, kw.length);
      }
      const questionLower = (kb.question ?? '').toLowerCase();
      for (const word of queryWords) {
        if (questionLower.includes(word)) score += 2;
      }
      if (score > bestScore) {
        bestScore = score;
        best = kb;
      }
    }

    if (best && bestScore >= 4) {
      await supabase
        .rpc('increment_chatbot_kb_hit', { _kb_id: best.id })
        .then(() => undefined, () => undefined);
      return await logInteraction(
        best.answer,
        best.category,
        followUps(best.category),
        'knowledge_base',
        best.id,
      );
    }

    // 2) Live database intent routing.
    if (/^(hi|hello|hey|greetings|hola|assalam|salaam|good morning|good afternoon|good evening)\b/i.test(query)) {
      const botLabel = chatbotConfig.bot_name?.trim() || `${ownerName}'s Assistant`;
      const defaultWelcome =
        chatbotConfig.welcome_message?.trim() ||
        `Hello! I am ${botLabel}. Ask me about ${ownerName}'s live projects, skills, service packages, pricing, certifications, or start a project inquiry.`;
      return await logInteraction(
        defaultWelcome,
        'greeting',
        configuredPrompts.length ? configuredPrompts : followUps('general'),
        'greeting',
      );
    }

    if (/project|portfolio|work|built|apps|case study/i.test(query)) {
      if (!projects.length) {
        return await logInteraction(
          'No projects have been published to the portfolio yet.',
          'projects',
          ['Tell me about your skills', 'How can I get in touch?'],
          'projects_empty',
        );
      }
      const list = projects
        .slice(0, 6)
        .map((p) => `• **${p.title}** (${p.category}): ${p.short_description}`)
        .join('\n\n');
      return await logInteraction(
        `Here are ${ownerName}'s published projects:\n\n${list}\n\nExplore any project card in the Projects section for case study details.`,
        'projects',
        followUps('projects'),
        'projects_db',
      );
    }

    if (/skill|tech|stack|language|framework|database|cloud|ai|ml/i.test(query)) {
      if (!skills.length) {
        return await logInteraction(
          'Technical skills are currently being updated in the CMS.',
          'skills',
          ['What projects have you built?', 'How can I contact you?'],
          'skills_empty',
        );
      }
      const featuredSkills = skills.filter((s) => s.featured);
      const selected = featuredSkills.length ? featuredSkills : skills.slice(0, 12);
      const byCategory = new Map<string, string[]>();
      for (const s of selected) {
        const bucket = byCategory.get(s.category) ?? [];
        bucket.push(`${s.name} (${s.percentage}%)`);
        byCategory.set(s.category, bucket);
      }
      const list = [...byCategory.entries()]
        .map(([cat, items]) => `• **${cat}**: ${items.join(', ')}`)
        .join('\n');
      return await logInteraction(
        `Core engineering stack:\n\n${list}`,
        'skills',
        followUps('skills'),
        'skills_db',
      );
    }

    if (/price|cost|rate|pricing|fee|charge|quote|estimate|package|service|hire/i.test(query)) {
      if (!services.length) {
        return await logInteraction(
          'Service packages are currently being finalized. Please use the Contact form to request a custom quote.',
          'services',
          ['How can I contact you?', 'What projects have you built?'],
          'services_empty',
        );
      }
      const list = services
        .map(
          (s) =>
            `• **${s.title}**${s.timeline_estimate ? ` (${s.timeline_estimate})` : ''}: starting at ${s.starting_price || 'custom quote'}`,
        )
        .join('\n');
      return await logInteraction(
        `Active services & transparent milestones:\n\n${list}\n\nYou can customize tiers, add-ons, or run a scope estimate in the Services section!`,
        'services',
        followUps('services'),
        'services_db',
      );
    }

    if (/certif|award|degree|credential|license/i.test(query) && certificates.length) {
      const list = certificates
        .map((c) => `• **${c.title}** — *${c.issuer}* (${c.year})`)
        .join('\n');
      return await logInteraction(
        `Verified certifications & credentials:\n\n${list}`,
        'certificates',
        followUps('certificates'),
        'certificates_db',
      );
    }

    if (/review|testimonial|client|feedback|rating/i.test(query) && testimonials.length) {
      const avg = (
        testimonials.reduce((acc, t) => acc + (t.rating || 5), 0) / testimonials.length
      ).toFixed(1);
      const top = testimonials
        .slice(0, 3)
        .map((t) => `• **${t.name}** (${t.role}${t.company ? `, ${t.company}` : ''}) — "${t.text}"`)
        .join('\n\n');
      return await logInteraction(
        `Client feedback (average rating **${avg}/5** across recent reviews):\n\n${top}`,
        'testimonials',
        followUps('testimonials'),
        'testimonials_db',
      );
    }

    if (/contact|email|phone|whatsapp|reach|call|meeting|interview|talk/i.test(query)) {
      const lines = [
        profile.email ? `✉️ **Email**: ${profile.email}` : null,
        profile.whatsapp ? `📱 **WhatsApp**: ${profile.whatsapp}` : null,
        profile.phone ? `📞 **Phone**: ${profile.phone}` : null,
        profile.linkedin ? `💼 **LinkedIn**: ${profile.linkedin}` : null,
        profile.location ? `📍 **Location**: ${profile.location}` : null,
        settings?.working_hours ? `🕒 **Hours**: ${settings.working_hours} (${settings.timezone || 'UTC'})` : null,
      ]
        .filter(Boolean)
        .join('\n');

      const reply = lines
        ? `You can reach ${ownerName} directly:\n\n${lines}\n\nYou can also start a project brief right inside this assistant.`
        : 'Please use the Contact section on this page to send your inquiry directly.';
      return await logInteraction(reply, 'contact', followUps('contact'), 'contact_db');
    }

    if (/cv|resume|pdf|download/i.test(query)) {
      return await logInteraction(
        profile.resume_url
          ? `View or download ${ownerName}'s latest Resume / CV:\n\n📄 [Download CV](${profile.resume_url})`
          : 'A downloadable CV is not published yet — please request one via the Contact form.',
        'cv',
        followUps('cv'),
        'cv_db',
      );
    }

    if (/availab|open for work|freelance|remote|full[- ]?time|contract/i.test(query)) {
      const available = profile.available_for_hire !== false;
      const loc = profile.location ? ` based in **${profile.location}**` : '';
      return await logInteraction(
        available
          ? `Yes! **${ownerName}**${loc} is currently **available** for freelance projects, contracts, and remote engineering roles.`
          : `**${ownerName}** is currently booked for new full-time commitments, though upcoming advisory milestones can be discussed via the contact form.`,
        'availability',
        followUps('availability'),
        'availability_db',
      );
    }

    if (/experience|background|history|career|companies|education/i.test(query) && experiences.length) {
      const list = experiences
        .map((e) => `• **${e.title}** at *${e.company_or_school}* (${e.period})`)
        .join('\n');
      return await logInteraction(
        `Experience & background${profile.years_experience ? ` (${profile.years_experience} years)` : ''}:\n\n${list}`,
        'experience',
        followUps('experience'),
        'experience_db',
      );
    }

    const fallbackReply =
      chatbotConfig.fallback_message?.trim() ||
      `I could not find an exact match for "${message}" in the live portfolio knowledge base. You can ask about projects, skills, active services, certifications, or click "Start a Project Brief" below.`;
    return await logInteraction(
      fallbackReply,
      'general',
      configuredPrompts.length ? configuredPrompts : followUps('general'),
      'fallback',
    );
  } catch (err) {
    console.error('chatbot-ask failed:', err);
    return json(
      {
        reply: 'The portfolio assistant encountered an error connecting to the database. Please try again shortly or use the Contact form.',
        category: 'error',
      },
      500,
    );
  }
});
