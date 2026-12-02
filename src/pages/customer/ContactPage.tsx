import React, { useState } from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { Button } from '@/src/components/common/Button';
import { Input } from '@/src/components/common/Input';
import { Select } from '@/src/components/common/Select';
import { Textarea } from '@/src/components/common/Textarea';
import { useAuth } from '@/src/hooks/useAuth';
import { useStoreConfig } from '@/src/hooks/useStoreConfig';
import { useToast } from '@/src/hooks/useToast';
import { APP_CONFIG } from '@/src/lib/config';
import { databaseService } from '@/src/services/database.service';
import { isValidEmail, validateRequired } from '@/src/utils/validation';

const SUBJECT_OPTIONS = [
  { label: 'Order Enquiry', value: 'Order Enquiry' },
  { label: 'Product Information', value: 'Product Information' },
  { label: 'Delivery & Logistics', value: 'Delivery & Logistics' },
  { label: 'Payment Support', value: 'Payment Support' },
  { label: 'Other', value: 'Other' },
];

export const ContactPage: React.FC = () => {
  const { isConfigured } = useAuth();
  const { settings } = useStoreConfig();
  const { showToast } = useToast();

  const branding = settings.store_branding;
  const storeName = branding.store_name || APP_CONFIG.appName;
  const supportEmail = branding.support_email || APP_CONFIG.supportEmail;
  const supportPhone = branding.support_phone || APP_CONFIG.supportPhone;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('Order Enquiry');
  const [message, setMessage] = useState('');
  const [errors, setErrors] = useState<Record<string, string | null>>({});
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors = {
      name: validateRequired(name, 'Full name'),
      email:
        validateRequired(email, 'Email address') ||
        (!isValidEmail(email) ? 'Enter a valid email address.' : null),
      subject: validateRequired(subject, 'Subject'),
      message: validateRequired(message, 'Message'),
    };

    if (Object.values(nextErrors).some(Boolean)) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);
    const result = await databaseService.submitContactMessage({
      name,
      email,
      phone: phone || null,
      subject,
      message,
    });
    setSubmitting(false);

    if (result.error) {
      showToast({
        title: 'Message not sent',
        message: result.error,
        variant: 'error',
      });
      return;
    }

    setName('');
    setEmail('');
    setPhone('');
    setMessage('');
    showToast({
      title: 'Enquiry submitted',
      message: 'Thank you for reaching out. Our team will respond shortly.',
      variant: 'success',
    });
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
      <div className="lg:col-span-5 space-y-6">
        <div className="space-y-2">
          <p className="text-xs font-medium text-slate-500">Customer Support</p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-slate-900">
            Contact {storeName}
          </h1>
          <p className="text-sm sm:text-base text-slate-600 leading-relaxed">
            Have a question about an order, product availability, or nationwide delivery? Send us a message directly.
          </p>
        </div>

        <div className="space-y-4 border-t border-slate-200 pt-6 text-sm text-slate-700">
          <div className="flex items-start gap-3">
            <Mail className="w-4 h-4 text-teal-600 mt-1 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-900">Email Support</p>
              <a
                href={`mailto:${supportEmail}`}
                className="text-slate-600 hover:text-teal-700 transition-colors"
              >
                {supportEmail}
              </a>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <Phone className="w-4 h-4 text-teal-600 mt-1 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-900">Customer Line</p>
              <a
                href={`tel:${supportPhone.replace(/[^\d+]/g, '')}`}
                className="font-mono-tabular text-slate-600 hover:text-teal-700 transition-colors"
              >
                {supportPhone}
              </a>
            </div>
          </div>
          <div className="flex items-start gap-3">
            <MapPin className="w-4 h-4 text-teal-600 mt-1 shrink-0" aria-hidden="true" />
            <div>
              <p className="font-medium text-slate-900">Operations</p>
              <p className="text-slate-600">Lagos & Nationwide Fulfillment, Nigeria</p>
            </div>
          </div>
        </div>
      </div>

      <div className="lg:col-span-7">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8 space-y-5">
          {!isConfigured && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900 leading-relaxed">
              Enquiry submissions persist to the Supabase <code className="font-mono-tabular font-semibold">contact_messages</code> table once environment credentials are configured.
            </div>
          )}

          <form onSubmit={handleSubmit} noValidate className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Full name"
                placeholder="Chinedu Eze"
                value={name}
                onChange={(e) => setName(e.target.value)}
                error={errors.name}
                required
              />
              <Input
                label="Email address"
                type="email"
                placeholder="chinedu@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                error={errors.email}
                required
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <Input
                label="Phone number (optional)"
                type="tel"
                placeholder="0803 000 0000"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
              />
              <Select
                label="Subject"
                options={SUBJECT_OPTIONS}
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                error={errors.subject}
                required
              />
            </div>

            <Textarea
              label="Message"
              placeholder="Share details of your enquiry or order reference..."
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              error={errors.message}
              required
            />

            <div className="pt-1">
              <Button type="submit" variant="primary" isLoading={submitting}>
                Send Message
              </Button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
