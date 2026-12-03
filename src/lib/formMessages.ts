// Localize the browser's own constraint-validation bubble without disabling native semantics.
export function installPersianValidation() {
  const isControl = (
    target: EventTarget | null,
  ): target is HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement =>
    target instanceof HTMLInputElement ||
    target instanceof HTMLTextAreaElement ||
    target instanceof HTMLSelectElement;
  const invalid = (event: Event) => {
    if (!isControl(event.target)) return;
    const input = event.target;
    const v = input.validity;
    let message = 'مقدار این فیلد معتبر نیست؛ دوباره بررسی کنید.';
    if (v.valueMissing) message = 'لطفاً این فیلد را کامل کنید.';
    else if (v.typeMismatch) message = 'لطفاً یک نشانی ایمیل معتبر وارد کنید.';
    else if (v.tooShort)
      message = 'مقدار واردشده کوتاه است؛ رمز عبور باید دست‌کم ۶ نویسه داشته باشد.';
    else if (v.tooLong) message = 'متن واردشده از طول مجاز بیشتر است.';
    else if (v.rangeUnderflow || v.rangeOverflow || v.stepMismatch || v.badInput)
      message = 'یک عدد صحیح مثبت در بازهٔ مجاز وارد کنید.';
    input.setCustomValidity(message);
  };
  const clear = (event: Event) => {
    if (isControl(event.target)) event.target.setCustomValidity('');
  };
  document.addEventListener('invalid', invalid, true);
  document.addEventListener('input', clear, true);
  document.addEventListener('change', clear, true);
  return () => {
    document.removeEventListener('invalid', invalid, true);
    document.removeEventListener('input', clear, true);
    document.removeEventListener('change', clear, true);
  };
}
