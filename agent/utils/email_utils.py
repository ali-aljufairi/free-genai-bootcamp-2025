"""
Utility functions for sending emails.
"""

import smtplib
from email.errors import MessageError
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from config import GMAIL_PASSWORD, GMAIL_USER, SMTP_PORT, SMTP_SERVER
from utils import log


def send_email(recipient_email, subject, body):
    """
    Send an email using SMTP.

    Args:
        recipient_email (str): The recipient's email address
        subject (str): The email subject
        body (str): The HTML body content of the email

    Returns:
        bool: True if email was sent successfully, False otherwise
    """
    try:
        message = MIMEMultipart()
        message["From"] = GMAIL_USER
        message["To"] = recipient_email
        message["Subject"] = subject

        message.attach(MIMEText(body, "html"))

        with smtplib.SMTP(SMTP_SERVER, SMTP_PORT, timeout=20) as server:
            server.starttls()
            server.login(GMAIL_USER, GMAIL_PASSWORD)
            server.send_message(message)

            log("Email sent.")
            return True

    except (OSError, MessageError, ValueError, TypeError, RuntimeError):
        log("Failed to send email.")
        return False
