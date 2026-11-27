using System.Security.Cryptography;
using ExamShield.Core.Interfaces;

namespace ExamShield.Infrastructure.Services;

public sealed class VerificationCodeGenerator : IVerificationCodeGenerator
{
    // Alphabet without 0, O, 1, I, L
    private const string Alphabet = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";

    public string GenerateCode()
    {
        Span<char> buffer = stackalloc char[14];
        for (int i = 0; i < 14; i++)
        {
            if (i == 4 || i == 9)
            {
                buffer[i] = '-';
            }
            else
            {
                buffer[i] = Alphabet[RandomNumberGenerator.GetInt32(Alphabet.Length)];
            }
        }
        return new string(buffer);
    }
}
