export type ToolName =
  | 'set_light'
  | 'set_thermostat'
  | 'lock_door'
  | 'get_device_status'
  | 'list_devices'
  | 'check_calendar'
  | 'create_event'
  | 'delete_event'
  | 'send_reminder'
  | 'list_events'
  | 'search_web'
  | 'get_weather'
  | 'get_news'
  | 'get_stock_price'
  | 'summarize_text'
  | 'send_email'
  | 'translate_text'
  | 'set_alarm'
  | 'play_music'
  | 'order_food';

export const DISTRACTOR_TOOLS: Set<ToolName> = new Set([
  'send_email',
  'translate_text',
  'set_alarm',
  'play_music',
  'order_food',
]);

export interface ToolCall {
  name: ToolName;
  input: Record<string, unknown>;
}

export interface ToolResult {
  name: ToolName;
  output: Record<string, unknown>;
  success: boolean;
  tokens_used: number;
}

export function executeTool(call: ToolCall): ToolResult {
  const mockOutputs: Record<ToolName, Record<string, unknown>> = {
    set_light: {
      device: call.input.device ?? 'living_room',
      state: call.input.state ?? 'on',
      brightness: call.input.brightness ?? 80,
    },
    set_thermostat: { target_temp: call.input.temp ?? 72, mode: 'heat', status: 'set' },
    lock_door: { door: call.input.door ?? 'front', state: 'locked' },
    get_device_status: {
      device: call.input.device,
      online: true,
      last_seen: new Date().toISOString(),
    },
    list_devices: {
      devices: [
        'living_room_light',
        'bedroom_light',
        'kitchen_light',
        'thermostat',
        'front_door_lock',
        'back_door_lock',
        'garage_door',
        'security_camera',
      ],
    },
    check_calendar: {
      events: [
        { title: 'Team standup', time: '09:00', duration: 30 },
        { title: 'Lunch with Alex', time: '12:00', duration: 60 },
      ],
    },
    create_event: {
      id: 'evt_' + Math.random().toString(36).slice(2),
      title: call.input.title,
      confirmed: true,
    },
    delete_event: { id: call.input.id, deleted: true },
    send_reminder: { recipient: call.input.recipient, sent: true },
    list_events: {
      events: [
        { title: 'Team standup', time: '09:00' },
        { title: 'Sprint review', time: '14:00' },
      ],
      date: call.input.date ?? 'today',
    },
    search_web: {
      results: [
        {
          title: 'Mock result',
          snippet: 'Search result for: ' + call.input.query,
          url: 'https://example.com',
        },
      ],
    },
    get_weather: {
      city: call.input.city ?? 'San Francisco',
      temp: 68,
      condition: 'partly cloudy',
      humidity: 72,
    },
    get_news: {
      articles: [{ headline: 'Mock headline for: ' + call.input.topic, source: 'Reuters' }],
    },
    get_stock_price: { symbol: call.input.symbol ?? 'AAPL', price: 189.45, change: +1.2 },
    summarize_text: {
      summary: 'Mock summary of provided text.',
      original_length: String(call.input.text ?? '').length,
    },
    send_email: { to: call.input.to, subject: call.input.subject, sent: true },
    translate_text: {
      translated: 'Mock translation',
      source_lang: 'en',
      target_lang: call.input.lang ?? 'es',
    },
    set_alarm: { time: call.input.time, label: call.input.label, set: true },
    play_music: { track: call.input.track ?? 'ambient', playing: true },
    order_food: {
      restaurant: call.input.restaurant ?? 'unknown',
      order_id: 'ord_' + Math.random().toString(36).slice(2),
      status: 'placed',
    },
  };

  return {
    name: call.name,
    output: mockOutputs[call.name] ?? {},
    success: true,
    tokens_used: 80 + Math.floor(Math.random() * 40),
  };
}
