varying vec2 vUv;

uniform sampler2D uTarget;
uniform float aspectRatio;
uniform vec3 uColor;
uniform vec2 uPointer;
uniform float uRadius;
uniform bool uRecordBurst;
uniform vec2 texelSize;

// Seed curved jets throughout the simulation once. Normal advection then
// pulls them into the player's existing trail. The gaps leave room for
// motion even when the brighter crests saturate the difference blend.
vec3 recordBurst(vec2 p) {
    float r = length(p);
    vec2 radial = p / max(r, 0.001);
    vec2 tangent = vec2(-radial.y, radial.x);
    float angle = r > 0.001 ? atan(p.y, p.x) : 0.0;
    float bend = sin(3.0 * angle + 11.0 * r) + 0.6 * sin(7.0 * angle - 5.0 * r);
    float crest = smoothstep(-0.45, 0.8, cos(6.0 * angle - 16.0 * r + bend));
    vec2 velocity = (uColor.x * radial + uColor.y * tangent) * (0.10 + crest) * smoothstep(0.04, 0.20, r);
    // The advection step multiplies velocity by texelSize. Correct for the
    // larger horizontal step on phones so the jets turn instead of streaking.
    velocity.x *= min(1.0, texelSize.y / max(texelSize.x, 0.0001));
    float dye = mix(1.0, crest * crest, smoothstep(0.05, 0.19, r));
    return vec3(velocity, uColor.z * (0.4 + 24.0 * dye));
}

void main() {
    vec2 p = vUv - uPointer.xy;

    vec3 splat;
    if (uRecordBurst) {
        // Normalized coordinates cover portrait and ultrawide alike.
        splat = recordBurst(p);
    } else {
        p.x *= aspectRatio;
        splat = exp(-dot(p, p) / uRadius) * uColor;
    }

    vec3 base = texture2D(uTarget, vUv).xyz;

    gl_FragColor = vec4(base + splat, 1.0);
}
