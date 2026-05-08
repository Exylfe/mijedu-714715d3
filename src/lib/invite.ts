import { toast } from 'sonner';
import { SIGNUP_URL } from './constants';

export async function shareInvite(nickname?: string) {
  const intro = nickname ? `Hey, it's ${nickname}!` : 'Hey!';
  const message = `${intro} I'm using Mijedu — Malawi's student super-app for tribes, the Bwalo Market, AI study help and more. Come join me:\n${SIGNUP_URL}`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: 'Join me on Mijedu', text: message, url: SIGNUP_URL });
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(message);
    toast.success('Invite message copied! Paste it anywhere to share.');
  } catch {
    toast.error('Could not copy invite. Please try again.');
  }
}

export async function sharePostWithSignup(opts: {
  postId: string;
  content: string;
  nickname?: string;
}) {
  const postUrl = `${window.location.origin}/post/${opts.postId}`;
  const author = opts.nickname ? `@${opts.nickname}` : 'a Mijedu student';
  const trimmed = opts.content.length > 280 ? opts.content.slice(0, 280) + '…' : opts.content;
  const payload = `${trimmed}\n\n— Shared from Mijedu by ${author}\nRead more: ${postUrl}\n\nJoin Mijedu (Malawi's student super-app):\n${SIGNUP_URL}`;

  if (typeof navigator !== 'undefined' && navigator.share) {
    try {
      await navigator.share({ title: 'Check out this post on Mijedu', text: payload, url: SIGNUP_URL });
      return;
    } catch (err: any) {
      if (err?.name === 'AbortError') return;
    }
  }

  try {
    await navigator.clipboard.writeText(payload);
    toast.success('Post + signup link copied!');
  } catch {
    toast.error('Could not copy. Please try again.');
  }
}
