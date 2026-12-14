vec4 material(vec3 position, vec2 uv, float time) {
    // Base metallic Christmas red from uPrimary
    vec3 baseColor = uPrimary;
    vec3 accentColor = mix(uSecondary, vec3(1.0), 0.25);

    // Slight vertical gradient to add depth
    float vGrad = clamp(uv.y * 1.4, 0.0, 1.0);
    vec3 gradTint = mix(baseColor * 0.4, baseColor, vGrad);

    // Candy-cane style diagonal stripes
    float stripeFreq = 8.0 * max(uScale, 0.25);
    float stripeCoord = uv.x * stripeFreq + uv.y * stripeFreq * 0.6;
    float stripeMask = step(0.5, fract(stripeCoord));
    vec3 stripeColor = mix(gradTint, accentColor, stripeMask * 0.8);

    // Basic shading vectors
    vec3 N = normalize(position);
    vec3 V = normalize(vec3(0.0, 0.0, 3.0) - position);

    // Slowly rotating key light
    vec3 L = normalize(vec3(sin(time * 0.4), 0.8, cos(time * 0.4)));
    vec3 H = normalize(L + V);

    float NdotL = max(dot(N, L), 0.0);
    float NdotH = max(dot(N, H), 0.0);
    float NdotV = max(dot(N, V), 0.0);

    // Metallic specular
    vec3 specColor = mix(vec3(0.04), baseColor, 0.9);
    float gloss = 64.0;
    float spec = pow(NdotH, gloss);

    // Rim light for ornament edge glow
    float rim = pow(1.0 - NdotV, 3.0);
    vec3 rimColor = vec3(0.8, 0.9, 1.0);

    // Twinkling sparkles
    vec2 p = uv * (8.0 * max(uScale, 0.25)) + vec2(time * 0.25, -time * 0.2);
    vec2 ip = floor(p);
    vec2 fp = fract(p);
    float rnd = fract(sin(dot(ip, vec2(127.1, 311.7))) * 43758.5453123);
    vec2 center = vec2(0.5) + (rnd - 0.5) * 0.3;
    float d = length(fp - center);
    float sparkle = smoothstep(0.22, 0.0, d) * rnd;
    sparkle *= 0.4 + 0.6 * sin(time * 6.0 + rnd * 10.0);
    vec3 sparkleColor = vec3(1.0, 0.95, 0.9) * sparkle * 1.8;

    // Combine shading
    float diffuseTerm = 0.25 + 0.9 * NdotL;
    vec3 litBase = stripeColor * diffuseTerm;
    vec3 specularTerm = specColor * spec * 1.6;
    vec3 rimTerm = rimColor * rim * 0.5;

    vec3 color = litBase + specularTerm + rimTerm + sparkleColor;

    // Subtle clamp to keep highlights under control
    color = clamp(color, 0.0, 4.0);

    return vec4(color, 1.0);
}